import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { resolveAiModeFromEnv } from "@/lib/ai";
import { safeJsonParse } from "@/lib/validation";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const filter = (searchParams.get("filter") || "all").toLowerCase();
  const q = (searchParams.get("q") || "").trim();

  // RBAC: Salespersons without canViewAllCalls only see their assigned/unassigned calls
  const scopeWhere = user.permissions.canViewAllCalls
    ? {}
    : {
        OR: [{ assignedUserId: user.id }, { assignedUserId: null }],
      };

  const where: Record<string, unknown> = { ...scopeWhere };

  switch (filter) {
    case "needs_review":
      where.status = { in: ["NEEDS_REVIEW", "FAILED", "QUEUED", "TRANSCRIBING"] };
      where.isPersonal = false;
      break;
    case "quotations":
      where.intent = "QUOTATION_REQUEST";
      where.isPersonal = false;
      break;
    case "orders":
      where.intent = "NEW_ORDER";
      where.isPersonal = false;
      break;
    case "missed":
      where.OR = [{ direction: "MISSED" }, { intent: "MISSED_CALL" }];
      break;
    case "personal":
      where.isPersonal = true;
      break;
    case "business":
    default:
      if (filter === "all") {
        // Show all calls including ignored/personal so nothing is hidden
      }
      break;
  }

  if (q) {
    where.AND = [
      {
        OR: [
          { phoneNumber: { contains: q } },
          { summary: { contains: q } },
          { lead: { firmName: { contains: q } } },
          { lead: { contactName: { contains: q } } },
        ],
      },
    ];
  }

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [calls, allTodayCalls, pendingReviewCount, failedCount, draftQuotes, overdueTasks, settings] =
    await Promise.all([
      prisma.callRecord.findMany({
        where,
        orderBy: { callTimestamp: "desc" },
        take: 100,
        include: {
          lead: {
            select: {
              id: true,
              firmName: true,
              contactName: true,
              billingName: true,
              pipelineStage: true,
              status: true,
            },
          },
          assignedUser: { select: { id: true, name: true, role: true } },
          device: { select: { id: true, name: true } },
          lineItems: { orderBy: { id: "asc" } },
          quote: {
            select: {
              id: true,
              referenceCode: true,
              type: true,
              status: true,
              totalAmount: true,
            },
          },
        },
      }),
      prisma.callRecord.count({
        where: { ...scopeWhere, callTimestamp: { gte: startOfToday } },
      }),
      prisma.callRecord.count({
        where: {
          ...scopeWhere,
          status: { in: ["NEEDS_REVIEW", "FAILED"] },
          isPersonal: false,
        },
      }),
      prisma.callRecord.count({
        where: { ...scopeWhere, status: "FAILED", isPersonal: false },
      }),
      prisma.quotationOrOrder.findMany({
        where: { status: { in: ["DRAFT", "SENT"] } },
        select: { totalAmount: true },
      }),
      prisma.followUpTask.count({
        where: {
          completed: false,
          dueAt: { lt: new Date() },
        },
      }),
      prisma.appSetting.findUnique({ where: { id: "default" } }),
    ]);

  // Sum drafted value from DRAFT/SENT quotes plus un-synced NEEDS_REVIEW line items
  let draftedValue = draftQuotes.reduce((acc, row) => acc + (row.totalAmount || 0), 0);
  const unsyncedReviewCalls = await prisma.callRecord.findMany({
    where: {
      ...scopeWhere,
      status: "NEEDS_REVIEW",
      isPersonal: false,
      quote: null,
    },
    include: { lineItems: true },
  });
  for (const c of unsyncedReviewCalls) {
    draftedValue += c.lineItems.reduce((sum, li) => sum + li.quantity * li.unitPrice, 0);
  }

  const serialized = calls.map((c) => ({
    ...c,
    transcript: safeJsonParse(c.transcriptJson, []),
    fieldConfidence: safeJsonParse(c.fieldConfidenceJson, {}),
    intelligence: safeJsonParse(c.intelligenceJson, null),
  }));

  return NextResponse.json({
    calls: serialized,
    kpis: {
      todaysCalls: allTodayCalls,
      pendingReview: pendingReviewCount,
      failedCalls: failedCount,
      draftedValue,
      overdueTasks,
    },
    aiMode: resolveAiModeFromEnv(settings?.aiMode),
    companyName: settings?.companyName || "CallSync CRM",
  });
}
