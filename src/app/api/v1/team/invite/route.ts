import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { generateSecureToken, sha256Hex } from "@/lib/crypto";
import { DEFAULT_PERMISSIONS_BY_ROLE } from "@/lib/permissions";
import { CreateInviteSchema } from "@/lib/validation";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageTeam) {
    return forbiddenResponse("Only admins can invite team members.");
  }

  const body = await request.json().catch(() => null);
  const parsed = CreateInviteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid invitation payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return NextResponse.json({ error: "A user with this email already exists." }, { status: 409 });
  }

  const token = generateSecureToken(24);
  const permissions = {
    ...DEFAULT_PERMISSIONS_BY_ROLE[parsed.data.role],
    ...(parsed.data.permissions || {}),
  };

  const invite = await prisma.invitation.create({
    data: {
      email,
      role: parsed.data.role,
      permissionsJson: JSON.stringify(permissions),
      tokenHash: sha256Hex(token),
      invitedById: user.id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "TEAM_INVITE_CREATED",
    entityType: "Invitation",
    entityId: invite.id,
    metadata: { email, role: parsed.data.role },
  });

  const origin = new URL(request.url).origin;
  return NextResponse.json(
    {
      ok: true,
      invitation: {
        id: invite.id,
        email: invite.email,
        role: invite.role,
        expiresAt: invite.expiresAt,
      },
      inviteUrl: `${origin}/invite/${token}`,
      note: "Configure SMTP in production to send emails automatically; copy this link directly for now.",
    },
    { status: 201 }
  );
}
