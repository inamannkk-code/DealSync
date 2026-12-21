import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { createDatabaseBackup } from "@/lib/backup";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageBackups && user.role !== "MANAGER") {
    return forbiddenResponse("Insufficient permissions to view backups.");
  }

  const backups = await prisma.backupRecord.findMany({
    orderBy: { createdAt: "desc" },
    include: { createdBy: { select: { name: true, email: true } } },
  });

  return NextResponse.json({ backups });
}

export async function POST() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageBackups) {
    return forbiddenResponse("Only admins can create database backups.");
  }

  try {
    const record = await createDatabaseBackup("MANUAL", user.id);
    await logAudit({
      userId: user.id,
      actorLabel: user.email,
      action: "BACKUP_CREATED",
      entityType: "BackupRecord",
      entityId: record.id,
      metadata: { filename: record.filename, sizeBytes: record.sizeBytes },
    });
    return NextResponse.json({ ok: true, backup: record }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup failed" },
      { status: 500 }
    );
  }
}
