import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { resolvePermissions } from "@/lib/permissions";
import { RoleSchema } from "@/lib/validation";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const [members, invitations] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        phone: true,
        active: true,
        permissionsJson: true,
        createdAt: true,
        _count: { select: { assignedCalls: true, ownedQuotes: true } },
      },
    }),
    prisma.invitation.findMany({
      where: { acceptedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        email: true,
        role: true,
        expiresAt: true,
        createdAt: true,
      },
    }),
  ]);

  return NextResponse.json({
    members: members.map((m) => ({
      ...m,
      permissions: resolvePermissions(m.role, m.permissionsJson),
      permissionsJson: undefined,
    })),
    invitations,
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageTeam) {
    return forbiddenResponse("Only admins can modify team roles or permissions.");
  }

  const body = await request.json().catch(() => null);
  if (!body?.userId) {
    return NextResponse.json({ error: "userId is required" }, { status: 400 });
  }

  const updateData: Record<string, unknown> = {};
  if (body.role) {
    const parsedRole = RoleSchema.safeParse(body.role);
    if (!parsedRole.success) {
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }
    updateData.role = parsedRole.data;
  }
  if (typeof body.active === "boolean") {
    updateData.active = body.active;
  }
  if (body.permissions && typeof body.permissions === "object") {
    updateData.permissionsJson = JSON.stringify(body.permissions);
  }

  const updated = await prisma.user.update({
    where: { id: String(body.userId) },
    data: updateData,
    select: { id: true, email: true, role: true, active: true, permissionsJson: true },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "TEAM_MEMBER_UPDATE",
    entityType: "User",
    entityId: updated.id,
    metadata: updateData,
  });

  return NextResponse.json({
    ok: true,
    member: {
      ...updated,
      permissions: resolvePermissions(updated.role, updated.permissionsJson),
    },
  });
}
