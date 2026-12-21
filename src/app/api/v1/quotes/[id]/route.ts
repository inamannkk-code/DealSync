import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { decryptText } from "@/lib/crypto";
import { UpdateQuoteSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { id } = await context.params;
  const [quote, settings] = await Promise.all([
    prisma.quotationOrOrder.findUnique({
      where: { id },
      include: {
        lead: true,
        owner: { select: { id: true, name: true, email: true, phone: true } },
        items: { orderBy: { id: "asc" } },
        callRecord: { select: { id: true, callTimestamp: true, durationSec: true, followUpPromise: true } },
      },
    }),
    prisma.appSetting.findUnique({ where: { id: "default" } }),
  ]);

  if (!quote) {
    return NextResponse.json({ error: "Quotation or Order not found" }, { status: 404 });
  }

  return NextResponse.json({
    quote: {
      ...quote,
      lead: {
        ...quote.lead,
        gstin: quote.lead.gstinEncrypted ? decryptText(quote.lead.gstinEncrypted) : "",
        gstinEncrypted: undefined,
      },
    },
    company: {
      name: settings?.companyName || "CallSync CRM",
      gstin: settings?.companyGstin || "",
      address: settings?.companyAddress || "",
      phone: settings?.companyPhone || "",
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { id } = await context.params;
  const rawBody = await request.json().catch(() => null);
  const parsed = UpdateQuoteSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid update payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.quotationOrOrder.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Record not found" }, { status: 404 });
  }

  const d = parsed.data;
  const taxRate = d.taxRate ?? existing.taxRate;
  const subtotal = existing.items.reduce((sum, i) => sum + i.quantity * i.unitPrice, 0);
  const taxAmount = Number(((subtotal * taxRate) / 100).toFixed(2));
  const totalAmount = Number((subtotal + taxAmount).toFixed(2));

  const nextStatus = d.status ?? existing.status;
  const nextType =
    nextStatus === "APPROVED" || nextStatus === "COMPLETED"
      ? "ORDER"
      : existing.type;

  const updated = await prisma.quotationOrOrder.update({
    where: { id },
    data: {
      status: nextStatus,
      type: nextType,
      pipelineStage:
        d.pipelineStage ??
        (nextStatus === "COMPLETED" || nextStatus === "APPROVED"
          ? "WON"
          : nextStatus === "SENT"
            ? "SENT"
            : nextStatus === "LOST"
              ? "LOST"
              : existing.pipelineStage),
      taxRate,
      subtotalAmount: subtotal,
      taxAmount,
      totalAmount,
      ...(d.notes !== undefined ? { notes: d.notes } : {}),
      ...(d.validUntil !== undefined
        ? { validUntil: d.validUntil ? new Date(d.validUntil) : null }
        : {}),
    },
    include: { lead: true, items: true },
  });

  // Sync lead status when quote is Won/Lost
  if (nextStatus === "APPROVED" || nextStatus === "COMPLETED") {
    await prisma.lead.update({
      where: { id: existing.leadId },
      data: { status: "WON", pipelineStage: "WON", dealValue: totalAmount },
    });
  } else if (nextStatus === "LOST") {
    await prisma.lead.update({
      where: { id: existing.leadId },
      data: { status: "LOST", pipelineStage: "LOST" },
    });
  } else if (nextStatus === "SENT") {
    await prisma.lead.update({
      where: { id: existing.leadId },
      data: { pipelineStage: "QUOTE_SENT" },
    });
  }

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "QUOTE_STATUS_UPDATE",
    entityType: "QuotationOrOrder",
    entityId: existing.referenceCode,
    metadata: { status: nextStatus, type: nextType, totalAmount },
  });

  return NextResponse.json({ ok: true, quote: updated });
}
