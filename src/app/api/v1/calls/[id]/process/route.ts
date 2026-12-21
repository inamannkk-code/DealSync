import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { processCallWithAI, resolveAiModeFromEnv } from "@/lib/ai";
import { authenticateUploadRequest } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { analyzeCallIntelligence, buildCustomerContext } from "@/lib/intelligence";
import { getOrCreateSettings } from "@/lib/settings";
import { readAudioFile } from "@/lib/storage";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await authenticateUploadRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const call = await prisma.callRecord.findUnique({ where: { id } });
  if (!call) {
    return NextResponse.json({ error: "Call record not found" }, { status: 404 });
  }

  const settings = await getOrCreateSettings();
  const effectiveAiMode = resolveAiModeFromEnv(settings.aiMode);

  await prisma.callRecord.update({
    where: { id },
    data: {
      status: "TRANSCRIBING",
      syncStatus: "PROCESSING",
      aiError: null,
    },
  });

  // Load real customer history & past orders for prompt context injection
  const customerCtx = await buildCustomerContext(call.phoneNumber);
  const contextLines: string[] = [];
  if (customerCtx?.lead) {
    contextLines.push(
      `Existing Customer: ${customerCtx.lead.firmName || "Unnamed"} (Contact: ${customerCtx.lead.contactName || "Unknown"})`,
      `Billing Name: ${customerCtx.lead.billingName || "—"}`,
      `Delivery Address: ${customerCtx.lead.deliveryAddress || "—"}`,
      `Total Past Orders: ${customerCtx.totalOrders}, Historical Revenue: ₹${customerCtx.totalRevenue}`
    );
    if (customerCtx.lastOrderItems.length > 0) {
      contextLines.push(
        `Last Order (${customerCtx.lastOrderRef}): ${customerCtx.lastOrderItems
          .map((i) => `${i.lastQuantity} ${i.lastUnit} ${i.productName} (${i.sizeOrSpec}) @ ₹${i.lastUnitPrice} [${i.priceType}]`)
          .join("; ")}`
      );
    }
  }

  let audioBuffer: Buffer | null = null;
  let audioFilename: string | null = null;
  if (call.audioUrl) {
    audioFilename = path.basename(call.audioUrl);
    audioBuffer = readAudioFile(audioFilename, call.audioEncrypted);
  }

  const result = await processCallWithAI(
    {
      callId: call.id,
      phoneNumber: call.phoneNumber,
      direction: call.direction,
      durationSec: call.durationSec,
      audioBuffer,
      audioFilename,
      customerContextText: contextLines.join("\n"),
      existingFirmName: customerCtx?.lead.firmName || "",
      existingContactName: customerCtx?.lead.contactName || "",
      existingAddress: customerCtx?.lead.deliveryAddress || "",
      lastOrderItems: customerCtx?.lastOrderItems.map((i) => ({
        productName: i.productName,
        sizeOrSpec: i.sizeOrSpec,
        quantity: i.lastQuantity,
        unit: i.lastUnit,
        unitPrice: i.lastUnitPrice,
      })),
    },
    {
      aiMode: effectiveAiMode,
      ollamaUrl: settings.ollamaUrl,
      ollamaModel: settings.ollamaModel,
      whisperMode: settings.whisperMode,
      whisperEndpoint: settings.whisperEndpoint,
      whisperCliPath: settings.whisperCliPath,
    }
  );

  // Strict honesty: if Gemini or Local AI fails, persist FAILED state for Retry / Manual Review.
  if (!result.ok || !result.data) {
    const failed = await prisma.callRecord.update({
      where: { id },
      data: {
        status: "FAILED",
        syncStatus: "ERROR",
        aiEngineUsed: result.engine,
        aiError: result.error || "AI processing failed",
        retryCount: { increment: 1 },
      },
      include: { lineItems: true, lead: true },
    });

    await logAudit({
      userId: auth.assignedUserId ?? null,
      actorLabel: auth.deviceName || "AI Pipeline",
      action: "CALL_AI_FAILED",
      entityType: "CallRecord",
      entityId: id,
      metadata: {
        engine: result.engine,
        modelUsed: result.modelUsed ?? null,
        rateLimited: Boolean(result.rateLimited),
        error: result.error,
      },
    });

    return NextResponse.json(
      {
        ok: false,
        engine: result.engine,
        rateLimited: Boolean(result.rateLimited),
        error: result.error,
        call: failed,
      },
      { status: result.rateLimited ? 429 : 502 }
    );
  }

  const ext = result.data;
  const fullTranscriptText = ext.transcript.map((s) => s.text).join(" ");
  const intelligence = await analyzeCallIntelligence({
    phoneNumber: call.phoneNumber,
    transcriptText: fullTranscriptText,
    currentProductNames: ext.lineItems.map((i) => i.productName),
  });

  const nextStatus = ext.isPersonal || ext.intent === "PERSONAL" ? "IGNORED" : "NEEDS_REVIEW";

  const updated = await prisma.$transaction(async (tx) => {
    await tx.lineItem.deleteMany({ where: { callRecordId: id } });

    return tx.callRecord.update({
      where: { id },
      data: {
        leadId: customerCtx?.lead.id ?? call.leadId,
        isPersonal: ext.isPersonal || ext.intent === "PERSONAL",
        status: nextStatus,
        syncStatus: "SYNCED",
        intent: ext.intent,
        language: ext.language,
        summary: ext.summary,
        transcriptJson: JSON.stringify(ext.transcript),
        fieldConfidenceJson: JSON.stringify(ext.fieldConfidence),
        confidenceScore: ext.confidenceScore,
        followUpPromise: ext.followUpPromise,
        followUpDueAt:
          ext.followUpDueAt && !Number.isNaN(Date.parse(ext.followUpDueAt))
            ? new Date(ext.followUpDueAt)
            : null,
        aiEngineUsed: result.engine,
        aiError: null,
        intelligenceJson: JSON.stringify(intelligence),
        lineItems: {
          create: ext.lineItems.map((item) => {
            const matchedHist = intelligence.historicalPriceHints.find((h) =>
              h.productName.toLowerCase().includes(item.productName.toLowerCase()) ||
              item.productName.toLowerCase().includes(h.productName.toLowerCase())
            );
            return {
              productName: item.productName,
              sizeOrSpec: item.sizeOrSpec || "",
              quantity: item.quantity,
              unit: item.unit || "pcs",
              unitPrice: item.unitPrice,
              priceType: item.priceType || "QUOTED_BY_US",
              confidence: item.confidence ?? 0.8,
              needsVerification: Boolean(item.needsVerification),
              audioTimestampSec: item.audioTimestampSec ?? null,
              historicalUnitPrice:
                item.historicalUnitPrice ?? matchedHist?.lastUnitPrice ?? null,
            };
          }),
        },
      },
      include: {
        lead: true,
        lineItems: true,
      },
    });
  });

  await logAudit({
    userId: auth.assignedUserId ?? null,
    actorLabel: auth.deviceName || "AI Pipeline",
    action: "CALL_AI_PROCESSED",
    entityType: "CallRecord",
    entityId: id,
    metadata: {
      engine: result.engine,
      modelUsed: result.modelUsed ?? null,
      intent: ext.intent,
      lineItemCount: ext.lineItems.length,
      isRepeatCustomer: intelligence.isRepeatCustomer,
    },
  });

  return NextResponse.json({
    ok: true,
    engine: result.engine,
    modelUsed: result.modelUsed ?? null,
    call: {
      ...updated,
      transcript: ext.transcript,
      fieldConfidence: ext.fieldConfidence,
      intelligence,
    },
  });
}
