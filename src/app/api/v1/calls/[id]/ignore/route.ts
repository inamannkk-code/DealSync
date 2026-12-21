import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const { id } = await context.params;
  const body = await request.json().catch(() => ({}));
  const isPersonal = typeof body.isPersonal === "boolean" ? body.isPersonal : false;

  const updated = await prisma.callRecord.update({
    where: { id },
    data: {
      status: "IGNORED",
      isPersonal,
      ...(isPersonal ? { intent: "PERSONAL" } : {}),
    },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "CALL_IGNORE",
    entityType: "CallRecord",
    entityId: id,
    metadata: { isPersonal },
  });

  return NextResponse.json({ ok: true, call: updated });
}
