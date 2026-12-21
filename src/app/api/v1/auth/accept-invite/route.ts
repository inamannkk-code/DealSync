import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, setSessionCookie } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { hashPassword, sha256Hex } from "@/lib/crypto";
import { resolvePermissions } from "@/lib/permissions";
import { AcceptInviteSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = AcceptInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid invitation details", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const tokenHash = sha256Hex(parsed.data.token.trim());
  const invite = await prisma.invitation.findUnique({ where: { tokenHash } });
  if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) {
    return NextResponse.json(
      { error: "Invitation link is invalid or expired." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findUnique({ where: { email: invite.email } });
  if (existing) {
    return NextResponse.json({ error: "Account already exists for this email." }, { status: 409 });
  }

  const user = await prisma.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        email: invite.email,
        name: parsed.data.name,
        passwordHash: hashPassword(parsed.data.password),
        role: invite.role,
        permissionsJson: invite.permissionsJson,
        phone: parsed.data.phone || null,
      },
    });
    await tx.invitation.update({
      where: { id: invite.id },
      data: { acceptedAt: new Date() },
    });
    return created;
  });

  const { token, expiresAt } = await createSession(user.id);
  await setSessionCookie(token, expiresAt);

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "TEAM_INVITE_ACCEPTED",
    entityType: "User",
    entityId: user.id,
    metadata: { role: user.role },
  });

  return NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      permissions: resolvePermissions(user.role, user.permissionsJson),
    },
  });
}
