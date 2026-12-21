import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { encryptText } from "@/lib/crypto";
import { normalizePhone } from "@/lib/format";
import { getOrCreateSettings } from "@/lib/settings";
import { ApproveCallSchema } from "@/lib/validation";

async function generateReferenceCode(type: "QUOTATION" | "ORDER"): Promise<string> {
  const prefix = type === "ORDER" ? "OR" : "QT";
  const year = new Date().getFullYear();
  const count = await prisma.quotationOrOrder.count({ where: { type } });
  const seq = String(count + 1).padStart(4, "0");
  const candidate = `${prefix}-${year}-${seq}`;
  const exists = await prisma.quotationOrOrder.findUnique({
    where: { referenceCode: candidate },
  });
  if (!exists) return candidate;
  return `${prefix}-${year}-${Date.now().toString().slice(-4)}`;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canApproveQuotes) {
    return forbiddenResponse("You do not have permission to approve calls.");
  }

  const { id } = await context.params;
  const rawBody = await request.json().catch(() => null);
  const parsed = ApproveCallSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid approval payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const existingCall = await prisma.callRecord.findUnique({
    where: { id },
    include: { lineItems: true, lead: true, quote: true },
  });

  if (!existingCall) {
    return NextResponse.json({ error: "Call not found" }, { status: 404 });
  }

  const settings = await getOrCreateSettings();
  const canonicalPhone = normalizePhone(existingCall.phoneNumber);
  const resolvedIntent = data.intent ?? existingCall.intent;
  const docType: "QUOTATION" | "ORDER" =
    data.documentType ?? (resolvedIntent === "NEW_ORDER" ? "ORDER" : "QUOTATION");
  const taxRate = data.taxRate ?? settings.defaultTaxRate;

  // Capture human corrections for future AI extraction improvement
  const corrections: {
    callRecordId: string;
    userId: string;
    entityType: string;
    fieldName: string;
    aiValue: string | null;
    correctedValue: string | null;
    language: string | null;
  }[] = [];

  if (existingCall.lead) {
    if (data.firmName && data.firmName !== existingCall.lead.firmName) {
      corrections.push({
        callRecordId: id,
        userId: user.id,
        entityType: "LEAD",
        fieldName: "firmName",
        aiValue: existingCall.lead.firmName,
        correctedValue: data.firmName,
        language: existingCall.language,
      });
    }
    if (data.deliveryAddress && data.deliveryAddress !== existingCall.lead.deliveryAddress) {
      corrections.push({
        callRecordId: id,
        userId: user.id,
        entityType: "LEAD",
        fieldName: "deliveryAddress",
        aiValue: existingCall.lead.deliveryAddress,
        correctedValue: data.deliveryAddress,
        language: existingCall.language,
      });
    }
  }
  if (data.intent && data.intent !== existingCall.intent) {
    corrections.push({
      callRecordId: id,
      userId: user.id,
      entityType: "CALL",
      fieldName: "intent",
      aiValue: existingCall.intent,
      correctedValue: data.intent,
      language: existingCall.language,
    });
  }
  for (const newItem of data.lineItems) {
    if (!newItem.id) continue;
    const prev = existingCall.lineItems.find((li) => li.id === newItem.id);
    if (!prev) continue;
    if (Number(prev.unitPrice) !== Number(newItem.unitPrice)) {
      corrections.push({
        callRecordId: id,
        userId: user.id,
        entityType: "LINE_ITEM",
        fieldName: `unitPrice:${newItem.productName}`,
        aiValue: String(prev.unitPrice),
        correctedValue: String(newItem.unitPrice),
        language: existingCall.language,
      });
    }
    if (Number(prev.quantity) !== Number(newItem.quantity)) {
      corrections.push({
        callRecordId: id,
        userId: user.id,
        entityType: "LINE_ITEM",
        fieldName: `quantity:${newItem.productName}`,
        aiValue: String(prev.quantity),
        correctedValue: String(newItem.quantity),
        language: existingCall.language,
      });
    }
  }

  // Recompute totals strictly on the server
  const subtotalAmount = data.lineItems.reduce(
    (sum, item) => sum + Number(item.quantity) * Number(item.unitPrice),
    0
  );
  const taxAmount = Number(((subtotalAmount * taxRate) / 100).toFixed(2));
  const totalAmount = Number((subtotalAmount + taxAmount).toFixed(2));

  const nextPipelineStage =
    data.pipelineStage ??
    (docType === "ORDER" ? "WON" : data.lineItems.length > 0 ? "QUOTE_SENT" : "QUALIFIED");
  const nextLeadStatus =
    docType === "ORDER" ? "WON" : data.followUpPromise ? "FOLLOW_UP" : "ACTIVE";

  const refCode =
    existingCall.quote?.referenceCode ?? (await generateReferenceCode(docType));

  const result = await prisma.$transaction(async (tx) => {
    // 1. Upsert Lead (prevents duplicate leads by normalized phone)
    const lead = await tx.lead.upsert({
      where: { phone: canonicalPhone },
      update: {
        firmName: data.firmName || existingCall.lead?.firmName || "",
        contactName: data.contactName || existingCall.lead?.contactName || "",
        billingName: data.billingName || existingCall.lead?.billingName || data.firmName || "",
        ...(data.gstin !== undefined
          ? { gstinEncrypted: data.gstin ? encryptText(data.gstin) : null }
          : {}),
        deliveryAddress: data.deliveryAddress || existingCall.lead?.deliveryAddress || "",
        city: data.city || existingCall.lead?.city || "",
        status: nextLeadStatus,
        pipelineStage: nextPipelineStage,
        ...(totalAmount > 0 ? { dealValue: totalAmount } : {}),
        notes: data.notes ?? existingCall.lead?.notes ?? "",
      },
      create: {
        phone: canonicalPhone,
        firmName: data.firmName || `Lead ${canonicalPhone.slice(-4)}`,
        contactName: data.contactName || "",
        billingName: data.billingName || data.firmName || "",
        gstinEncrypted: data.gstin ? encryptText(data.gstin) : null,
        deliveryAddress: data.deliveryAddress || "",
        city: data.city || "",
        status: nextLeadStatus,
        pipelineStage: nextPipelineStage,
        dealValue: totalAmount,
        notes: data.notes || "",
        ownerId: existingCall.assignedUserId ?? user.id,
      },
    });

    // 2. Replace LineItems with verified human values
    await tx.lineItem.deleteMany({ where: { callRecordId: id } });

    // 3. Create/update duplicate-safe QuotationOrOrder if line items exist
    let quote = existingCall.quote;
    if (data.lineItems.length > 0 && !data.isPersonal) {
      if (quote) {
        quote = await tx.quotationOrOrder.update({
          where: { id: quote.id },
          data: {
            leadId: lead.id,
            type: docType,
            status: docType === "ORDER" ? "APPROVED" : quote.status,
            pipelineStage: docType === "ORDER" ? "WON" : quote.pipelineStage,
            subtotalAmount,
            taxRate,
            taxAmount,
            totalAmount,
            notes: data.notes ?? quote.notes,
          },
        });
      } else {
        quote = await tx.quotationOrOrder.create({
          data: {
            referenceCode: refCode,
            leadId: lead.id,
            callRecordId: id,
            ownerId: existingCall.assignedUserId ?? user.id,
            type: docType,
            status: docType === "ORDER" ? "APPROVED" : "DRAFT",
            pipelineStage: docType === "ORDER" ? "WON" : "DRAFT",
            subtotalAmount,
            taxRate,
            taxAmount,
            totalAmount,
            validUntil:
              docType === "QUOTATION"
                ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
                : null,
            notes: data.notes || "",
          },
        });
      }

      await tx.lineItem.createMany({
        data: data.lineItems.map((item) => ({
          callRecordId: id,
          quoteId: quote!.id,
          productName: item.productName,
          sizeOrSpec: item.sizeOrSpec || "",
          quantity: item.quantity,
          unit: item.unit || "pcs",
          unitPrice: item.unitPrice,
          priceType: item.priceType || "CONFIRMED",
          confidence: 1,
          needsVerification: false,
          audioTimestampSec: item.audioTimestampSec ?? null,
          historicalUnitPrice: item.historicalUnitPrice ?? null,
        })),
      });
    }

    // 4. Create FollowUpTask if promised and not already created for this call
    let task = null;
    if (data.followUpPromise?.trim() && !data.isPersonal) {
      const existingTask = await tx.followUpTask.findFirst({
        where: { callRecordId: id, title: data.followUpPromise.trim() },
      });
      if (!existingTask) {
        task = await tx.followUpTask.create({
          data: {
            leadId: lead.id,
            callRecordId: id,
            assignedUserId: existingCall.assignedUserId ?? user.id,
            title: data.followUpPromise.trim(),
            priority: docType === "ORDER" ? "HIGH" : "MEDIUM",
            dueAt:
              data.followUpDueAt && !Number.isNaN(Date.parse(data.followUpDueAt))
                ? new Date(data.followUpDueAt)
                : new Date(Date.now() + 24 * 60 * 60 * 1000),
          },
        });
      }
    }

    // 5. Log manual corrections
    if (corrections.length > 0) {
      await tx.correctionLog.createMany({ data: corrections });
    }

    // 6. Mark call SYNCED (or IGNORED if switched to personal)
    const call = await tx.callRecord.update({
      where: { id },
      data: {
        leadId: lead.id,
        status: data.isPersonal ? "IGNORED" : "SYNCED",
        syncStatus: "SYNCED",
        isPersonal: data.isPersonal,
        intent: data.isPersonal ? "PERSONAL" : resolvedIntent,
        followUpPromise: data.followUpPromise ?? existingCall.followUpPromise,
        followUpDueAt:
          data.followUpDueAt && !Number.isNaN(Date.parse(data.followUpDueAt))
            ? new Date(data.followUpDueAt)
            : existingCall.followUpDueAt,
        aiError: null,
      },
      include: {
        lead: true,
        lineItems: true,
        quote: true,
        tasks: true,
      },
    });

    return { call, lead, quote, task, correctionsLogged: corrections.length };
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "CALL_APPROVE",
    entityType: "CallRecord",
    entityId: id,
    metadata: {
      leadId: result.lead.id,
      quoteRef: result.quote?.referenceCode ?? null,
      totalAmount,
      correctionsLogged: result.correctionsLogged,
    },
  });

  return NextResponse.json({
    ok: true,
    ...result,
  });
}
