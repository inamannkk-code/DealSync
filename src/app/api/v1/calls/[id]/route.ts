import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { decryptText } from "@/lib/crypto";
import { logAudit } from "@/lib/audit";
import { safeJsonParse } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { id } = await context.params;
  const call = await prisma.callRecord.findUnique({
    where: { id },
    include: {
      lead: {
        include: {
          quotes: {
            orderBy: { createdAt: "desc" },
            take: 5,
            include: { items: true },
          },
          tasks: {
            orderBy: { createdAt: "desc" },
            take: 5,
          },
        },
      },
      assignedUser: { select: { id: true, name: true, email: true, role: true } },
      device: { select: { id: true, name: true, appVersion: true } },
      lineItems: { orderBy: { id: "asc" } },
      quote: { include: { items: true } },
      tasks: { orderBy: { createdAt: "desc" } },
      corrections: { orderBy: { createdAt: "desc" }, take: 10 },
    },
  });

  if (!call) {
    return NextResponse.json({ error: "Call not found" }, { status: 404 });
  }

  if (
    !user.permissions.canViewAllCalls &&
    call.assignedUserId &&
    call.assignedUserId !== user.id
  ) {
    return forbiddenResponse("You do not have access to this call record.");
  }

  return NextResponse.json({
    call: {
      ...call,
      transcript: safeJsonParse(call.transcriptJson, []),
      fieldConfidence: safeJsonParse(call.fieldConfidenceJson, {}),
      intelligence: safeJsonParse(call.intelligenceJson, null),
      lead: call.lead
        ? {
            ...call.lead,
            gstin: call.lead.gstinEncrypted ? decryptText(call.lead.gstinEncrypted) : "",
            preferences: safeJsonParse(call.lead.preferencesJson, {}),
          }
        : null,
    },
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (user.role !== "ADMIN") {
    return forbiddenResponse("Only admins can permanently delete call records.");
  }

  const { id } = await context.params;
  await prisma.callRecord.delete({ where: { id } });
  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "CALL_DELETE",
    entityType: "CallRecord",
    entityId: id,
  });

  return NextResponse.json({ deleted: true });
}
