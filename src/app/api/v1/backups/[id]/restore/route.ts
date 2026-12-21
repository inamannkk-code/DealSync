import { NextResponse } from "next/server";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { restoreDatabaseBackup } from "@/lib/backup";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageBackups) {
    return forbiddenResponse("Only admins can restore backups.");
  }

  const { id } = await context.params;
  try {
    const result = await restoreDatabaseBackup(id);
    await logAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "BACKUP_RESTORED",
      entityType: "BackupRecord",
      entityId: id,
      metadata: result,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Restore failed" },
      { status: 500 }
    );
  }
}
