import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateUploadRequest } from "@/lib/auth";
import { decryptText } from "@/lib/crypto";
import { normalizePhone } from "@/lib/format";
import { analyzeCallIntelligence, buildCustomerContext } from "@/lib/intelligence";
import { safeJsonParse } from "@/lib/validation";

export async function GET(request: Request) {
  const auth = await authenticateUploadRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const phone = searchParams.get("phone")?.trim();
  const q = searchParams.get("q")?.trim() || "";
  const stage = searchParams.get("stage")?.trim() || "";
  const repeatOnly = searchParams.get("repeatOnly") === "true";

  // AI Context Lookup Mode (?phone=...)
  if (phone) {
    const canonical = normalizePhone(phone);
    if (!canonical) {
      return NextResponse.json({ found: false, lead: null, context: null });
    }
    const ctx = await buildCustomerContext(canonical);
    if (!ctx) {
      return NextResponse.json({ found: false, phone: canonical, lead: null, context: null });
    }
    const intel = await analyzeCallIntelligence({
      phoneNumber: canonical,
      transcriptText: "",
      currentProductNames: ctx.priceHints.map((h) => h.productName),
    });

    return NextResponse.json({
      found: true,
      lead: {
        ...ctx.lead,
        gstin: ctx.lead.gstinEncrypted ? decryptText(ctx.lead.gstinEncrypted) : "",
        preferences: safeJsonParse(ctx.lead.preferencesJson, {}),
      },
      intelligence: intel,
      pastOrders: ctx.lead.quotes,
      recentCalls: ctx.lead.calls,
      openTasks: ctx.lead.tasks,
    });
  }

  // Directory Search Mode
  const where: Record<string, unknown> = {};
  if (stage) {
    where.pipelineStage = stage;
  }
  if (q) {
    where.OR = [
      { firmName: { contains: q } },
      { contactName: { contains: q } },
      { billingName: { contains: q } },
      { phone: { contains: normalizePhone(q) || q } },
      { city: { contains: q } },
    ];
  }

  const leads = await prisma.lead.findMany({
    where,
    orderBy: { updatedAt: "desc" },
    include: {
      owner: { select: { id: true, name: true, role: true } },
      _count: { select: { calls: true, quotes: true, tasks: true } },
      quotes: {
        select: { status: true, type: true, totalAmount: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
      tasks: {
        where: { completed: false },
        select: { id: true, dueAt: true },
      },
    },
  });

  const enriched = leads
    .map((l) => {
      const wonOrders = l.quotes.filter((qt) =>
        ["APPROVED", "COMPLETED"].includes(qt.status)
      );
      const lifetimeRevenue = wonOrders.reduce((sum, qt) => sum + qt.totalAmount, 0);
      const isRepeatBuyer = wonOrders.length >= 2 || (wonOrders.length >= 1 && l._count.calls >= 2);
      const overdueTasks = l.tasks.filter(
        (t) => t.dueAt && new Date(t.dueAt).getTime() < Date.now()
      ).length;

      return {
        id: l.id,
        phone: l.phone,
        contactName: l.contactName,
        firmName: l.firmName,
        billingName: l.billingName,
        gstin: l.gstinEncrypted ? decryptText(l.gstinEncrypted) : "",
        deliveryAddress: l.deliveryAddress,
        city: l.city,
        status: l.status,
        pipelineStage: l.pipelineStage,
        dealValue: l.dealValue,
        notes: l.notes,
        owner: l.owner,
        counts: l._count,
        wonOrderCount: wonOrders.length,
        lifetimeRevenue,
        isRepeatBuyer,
        overdueTasks,
        lastQuoteAt: l.quotes[0]?.createdAt ?? null,
        updatedAt: l.updatedAt,
      };
    })
    .filter((l) => (repeatOnly ? l.isRepeatBuyer : true));

  return NextResponse.json({ leads: enriched });
}
