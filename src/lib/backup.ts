import fs from "fs";
import path from "path";
import { prisma } from "./db";
import { sha256Hex } from "./crypto";
import { getBackupDir } from "./storage";

function resolveSqliteDbPath(): string {
  const dbUrl = process.env.DATABASE_URL || "file:./dev.db";
  if (!dbUrl.startsWith("file:")) {
    throw new Error("File-based backup is only supported for SQLite DATABASE_URL. Use pg_dump for PostgreSQL.");
  }
  const rawPath = dbUrl.slice("file:".length);
  if (path.isAbsolute(rawPath)) return rawPath;
  // Prisma resolves relative file: URLs relative to prisma/ directory
  const prismaRelative = path.resolve(process.cwd(), "prisma", rawPath);
  if (fs.existsSync(prismaRelative)) return prismaRelative;
  return path.resolve(process.cwd(), rawPath);
}

export async function createDatabaseBackup(
  type: "MANUAL" | "AUTO" = "MANUAL",
  createdById?: string | null
) {
  const dbPath = resolveSqliteDbPath();
  if (!fs.existsSync(dbPath)) {
    throw new Error(`SQLite database file not found at ${dbPath}`);
  }
  // Ensure pending WAL/changes are flushed when supported
  await prisma.$executeRawUnsafe("PRAGMA wal_checkpoint(TRUNCATE);").catch(() => {});

  const backupDir = getBackupDir();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const filename = `callsync-backup-${stamp}.db`;
  const dest = path.join(backupDir, filename);

  const bytes = fs.readFileSync(dbPath);
  fs.writeFileSync(dest, bytes);
  const checksumSha256 = sha256Hex(bytes);

  const record = await prisma.backupRecord.create({
    data: {
      filename,
      sizeBytes: bytes.length,
      checksumSha256,
      type,
      createdById: createdById ?? null,
    },
  });

  return record;
}

export async function restoreDatabaseBackup(backupId: string) {
  const record = await prisma.backupRecord.findUnique({ where: { id: backupId } });
  if (!record) throw new Error("Backup record not found");

  const safeName = path.basename(record.filename);
  const backupDir = getBackupDir();
  const source = path.resolve(backupDir, safeName);
  if (!source.startsWith(backupDir + path.sep) || !fs.existsSync(source)) {
    throw new Error("Backup file missing on disk");
  }

  const bytes = fs.readFileSync(source);
  const actualHash = sha256Hex(bytes);
  if (actualHash !== record.checksumSha256) {
    throw new Error("Backup checksum mismatch — restore aborted for data integrity");
  }

  const dbPath = resolveSqliteDbPath();
  await prisma.$disconnect();
  // Keep a safety snapshot before overwriting
  const safety = path.join(backupDir, `pre-restore-${Date.now()}.db`);
  if (fs.existsSync(dbPath)) {
    fs.copyFileSync(dbPath, safety);
  }
  fs.writeFileSync(dbPath, bytes);
  await prisma.$connect();

  return { restoredFrom: record.filename, checksumVerified: true };
}
