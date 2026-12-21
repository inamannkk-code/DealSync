import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { decryptText, encryptText } from "@/lib/crypto";
import { analyzeCallIntelligence } from "@/lib/intelligence";
import { safeJsonParse, UpdateLeadSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { id } = await context.params;
  const lead = await prisma.lead.findUnique({
    where: { id },
    include: {
      owner: { select: { id: true, name: true, email: true, role: true } },
      calls: {
        orderBy: { callTimestamp: "desc" },
        include: { lineItems: true },
      },
      quotes: {
        orderBy: { createdAt: "desc" },
        include: { items: true },
      },
      tasks: {
        orderBy: [{ completed: "asc" }, { dueAt: "asc" }],
      },
    },
  });

  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  const allProductNames = lead.quotes.flatMap((q) => q.items.map((i) => i.productName));
  const intelligence = await analyzeCallIntelligence({
    phoneNumber: lead.phone,
    transcriptText: lead.calls
      .map((c) => safeJsonParse<{ text: string }[]>(c.transcriptJson, []).map((s) => s.text).join(" "))
      .join(" "),
    currentProductNames: allProductNames,
  });

  return NextResponse.json({
    lead: {
      ...lead,
      gstin: lead.gstinEncrypted ? decryptText(lead.gstinEncrypted) : "",
      preferences: safeJsonParse(lead.preferencesJson, {}),
      calls: lead.calls.map((c) => ({
        ...c,
        transcript: safeJsonParse(c.transcriptJson, []),
      })),
    },
    intelligence,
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
  const parsed = UpdateLeadSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid lead update payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const updated = await prisma.lead.update({
    where: { id },
    data: {
      ...(d.contactName !== undefined ? { contactName: d.contactName } : {}),
      ...(d.firmName !== undefined ? { firmName: d.firmName } : {}),
      ...(d.billingName !== undefined ? { billingName: d.billingName } : {}),
      ...(d.gstin !== undefined
        ? { gstinEncrypted: d.gstin ? encryptText(d.gstin) : null }
        : {}),
      ...(d.deliveryAddress !== undefined ? { deliveryAddress: d.deliveryAddress } : {}),
      ...(d.city !== undefined ? { city: d.city } : {}),
      ...(d.status !== undefined ? { status: d.status } : {}),
      ...(d.pipelineStage !== undefined ? { pipelineStage: d.pipelineStage } : {}),
      ...(d.dealValue !== undefined ? { dealValue: d.dealValue } : {}),
      ...(d.notes !== undefined ? { notes: d.notes } : {}),
      ...(d.ownerId !== undefined ? { ownerId: d.ownerId } : {}),
      ...(d.preferences !== undefined
        ? { preferencesJson: JSON.stringify(d.preferences) }
        : {}),
    },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "LEAD_UPDATE",
    entityType: "Lead",
    entityId: id,
    metadata: { status: d.status, pipelineStage: d.pipelineStage },
  });

  return NextResponse.json({
    ok: true,
    lead: {
      ...updated,
      gstin: updated.gstinEncrypted ? decryptText(updated.gstinEncrypted) : "",
    },
  });
}
