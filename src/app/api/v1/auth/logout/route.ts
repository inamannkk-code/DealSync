import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  const user = await getCurrentUser();
  if (user && !user.isImpliedLocalDemo) {
    await logAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "AUTH_LOGOUT",
      entityType: "User",
      entityId: user.id,
    });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
