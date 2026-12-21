import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { searchParams } = new URL(request.url);
  const filter = searchParams.get("filter") || "open";

  const where: Record<string, unknown> = {};
  if (filter === "open") where.completed = false;
  if (filter === "overdue") {
    where.completed = false;
    where.dueAt = { lt: new Date() };
  }

  const tasks = await prisma.followUpTask.findMany({
    where,
    orderBy: [{ completed: "asc" }, { dueAt: "asc" }],
    include: {
      lead: { select: { id: true, firmName: true, contactName: true, phone: true } },
      assignedUser: { select: { id: true, name: true } },
    },
  });

  return NextResponse.json({ tasks });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const body = await request.json().catch(() => null);
  if (!body?.leadId || !body?.title) {
    return NextResponse.json({ error: "leadId and title are required" }, { status: 400 });
  }

  const task = await prisma.followUpTask.create({
    data: {
      leadId: String(body.leadId),
      callRecordId: body.callRecordId ? String(body.callRecordId) : null,
      assignedUserId: user.id,
      title: String(body.title).slice(0, 300),
      notes: String(body.notes || "").slice(0, 1000),
      priority: ["LOW", "MEDIUM", "HIGH"].includes(body.priority) ? body.priority : "MEDIUM",
      dueAt: body.dueAt && !Number.isNaN(Date.parse(body.dueAt)) ? new Date(body.dueAt) : null,
    },
  });

  return NextResponse.json({ ok: true, task }, { status: 201 });
}
