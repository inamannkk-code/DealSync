import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const range = (searchParams.get("range") || "30d").toLowerCase();
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");

  const now = new Date();
  let start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  let end = new Date(now.getTime() + 60 * 60 * 1000);

  if (range === "today" || range === "daily") {
    start = new Date(now);
    start.setHours(0, 0, 0, 0);
  } else if (range === "7d" || range === "weekly") {
    start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === "30d" || range === "monthly") {
    start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  } else if (range === "90d") {
    start = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else if (range === "all") {
    start = new Date("2020-01-01T00:00:00Z");
  } else if (range === "custom" && fromParam) {
    const parsedFrom = new Date(fromParam);
    if (!Number.isNaN(parsedFrom.getTime())) start = parsedFrom;
    if (toParam) {
      const parsedTo = new Date(toParam);
      if (!Number.isNaN(parsedTo.getTime())) {
        parsedTo.setHours(23, 59, 59, 999);
        end = parsedTo;
      }
    }
  }

  const [calls, quotes, leads, users, tasks] = await Promise.all([
    prisma.callRecord.findMany({
      where: { callTimestamp: { gte: start, lte: end } },
      select: {
        id: true,
        direction: true,
        status: true,
        intent: true,
        isPersonal: true,
        assignedUserId: true,
        callTimestamp: true,
        leadId: true,
      },
    }),
    prisma.quotationOrOrder.findMany({
      where: { createdAt: { gte: start, lte: end } },
      include: {
        lead: { select: { id: true, firmName: true, phone: true } },
        owner: { select: { id: true, name: true, role: true } },
        items: true,
      },
    }),
    prisma.lead.findMany({
      include: {
        quotes: { select: { status: true, totalAmount: true, createdAt: true } },
      },
    }),
    prisma.user.findMany({
      where: { active: true },
      select: { id: true, name: true, email: true, role: true },
    }),
    prisma.followUpTask.findMany({
      where: { completed: false },
      select: { id: true, dueAt: true },
    }),
  ]);

  const businessCalls = calls.filter((c) => !c.isPersonal);
  const missedCalls = businessCalls.filter((c) => c.direction === "MISSED" || c.intent === "MISSED_CALL");
  const personalCalls = calls.filter((c) => c.isPersonal);

  const wonQuotes = quotes.filter((q) => ["APPROVED", "COMPLETED"].includes(q.status));
  const pendingQuotes = quotes.filter((q) => ["DRAFT", "SENT"].includes(q.status));
  const lostQuotes = quotes.filter((q) => q.status === "LOST");

  const revenue = wonQuotes.reduce((s, q) => s + q.totalAmount, 0);
  const pendingValue = pendingQuotes.reduce((s, q) => s + q.totalAmount, 0);
  const lostValue = lostQuotes.reduce((s, q) => s + q.totalAmount, 0);
  const avgOrderValue = wonQuotes.length > 0 ? revenue / wonQuotes.length : 0;
  const conversionRate =
    businessCalls.length > 0 ? (wonQuotes.length / businessCalls.length) * 100 : 0;

  // Daily trend buckets (last 7 entries or grouped by day)
  const dayBuckets = new Map<string, { label: string; calls: number; revenue: number }>();
  for (const c of businessCalls) {
    const key = c.callTimestamp.toISOString().slice(0, 10);
    const label = c.callTimestamp.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const entry = dayBuckets.get(key) ?? { label, calls: 0, revenue: 0 };
    entry.calls += 1;
    dayBuckets.set(key, entry);
  }
  for (const q of wonQuotes) {
    const key = q.createdAt.toISOString().slice(0, 10);
    const label = q.createdAt.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    const entry = dayBuckets.get(key) ?? { label, calls: 0, revenue: 0 };
    entry.revenue += q.totalAmount;
    dayBuckets.set(key, entry);
  }
  const trend = Array.from(dayBuckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, vals]) => ({ date, ...vals }));

  // Employee performance
  const employeePerformance = users.map((u) => {
    const uCalls = businessCalls.filter((c) => c.assignedUserId === u.id);
    const uWon = wonQuotes.filter((q) => q.ownerId === u.id);
    const uPending = pendingQuotes.filter((q) => q.ownerId === u.id);
    return {
      userId: u.id,
      name: u.name,
      role: u.role,
      callsHandled: uCalls.length,
      missedCalls: uCalls.filter((c) => c.direction === "MISSED").length,
      ordersWon: uWon.length,
      revenue: uWon.reduce((s, q) => s + q.totalAmount, 0),
      pendingQuotations: uPending.length,
    };
  });

  // Customer purchase history & repeat order analysis
  const customerHistory = leads
    .map((l) => {
      const orders = l.quotes.filter((q) => ["APPROVED", "COMPLETED"].includes(q.status));
      const allRevenue = orders.reduce((s, q) => s + q.totalAmount, 0);
      return {
        leadId: l.id,
        firmName: l.firmName || l.phone,
        phone: l.phone,
        pipelineStage: l.pipelineStage,
        orderCount: orders.length,
        quoteCount: l.quotes.length,
        lifetimeRevenue: allRevenue,
        isRepeatCustomer: orders.length >= 2 || (orders.length >= 1 && l.quotes.length >= 2),
      };
    })
    .sort((a, b) => b.lifetimeRevenue - a.lifetimeRevenue)
    .slice(0, 10);

  const customersWithOrders = leads.filter((l) =>
    l.quotes.some((q) => ["APPROVED", "COMPLETED"].includes(q.status))
  ).length;
  const repeatCustomers = customerHistory.filter((c) => c.isRepeatCustomer).length;
  const repeatRate =
    customersWithOrders > 0 ? (repeatCustomers / customersWithOrders) * 100 : 0;

  return NextResponse.json({
    range: { mode: range, from: start.toISOString(), to: end.toISOString() },
    summary: {
      totalBusinessCalls: businessCalls.length,
      personalCallsFiltered: personalCalls.length,
      missedCalls: missedCalls.length,
      wonOrders: wonQuotes.length,
      revenue,
      avgOrderValue,
      conversionRate,
      pendingQuotations: pendingQuotes.length,
      pendingValue,
      lostOpportunities: lostQuotes.length + missedCalls.length,
      lostValue,
      overdueTasks: tasks.filter((t) => t.dueAt && t.dueAt.getTime() < Date.now()).length,
      repeatRate,
    },
    trend,
    employeePerformance,
    customerHistory,
    pendingList: pendingQuotes.map((q) => ({
      id: q.id,
      referenceCode: q.referenceCode,
      firmName: q.lead.firmName || q.lead.phone,
      status: q.status,
      totalAmount: q.totalAmount,
      createdAt: q.createdAt,
    })),
  });
}
