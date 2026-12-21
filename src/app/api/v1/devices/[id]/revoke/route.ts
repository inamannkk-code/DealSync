import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageDevices) {
    return forbiddenResponse("You do not have permission to revoke devices.");
  }

  const { id } = await context.params;
  const device = await prisma.device.update({
    where: { id },
    data: { status: "REVOKED", revokedAt: new Date() },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "DEVICE_REVOKED",
    entityType: "Device",
    entityId: id,
    metadata: { name: device.name },
  });

  return NextResponse.json({ ok: true, device });
}
