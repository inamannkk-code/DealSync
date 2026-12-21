import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateUploadRequest } from "@/lib/auth";

export async function POST(request: Request) {
  const auth = await authenticateUploadRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => ({}));
  const pendingQueueCount = Number.isFinite(Number(body.pendingQueueCount))
    ? Math.max(0, Math.floor(Number(body.pendingQueueCount)))
    : 0;
  const appVersion = typeof body.appVersion === "string" ? body.appVersion.slice(0, 40) : undefined;

  if (auth.deviceId) {
    const updated = await prisma.device.update({
      where: { id: auth.deviceId },
      data: {
        lastSyncAt: new Date(),
        pendingQueueCount,
        ...(appVersion ? { appVersion } : {}),
      },
      select: {
        id: true,
        name: true,
        status: true,
        lastSyncAt: true,
        pendingQueueCount: true,
      },
    });
    return NextResponse.json({
      ok: true,
      serverTime: new Date().toISOString(),
      device: updated,
    });
  }

  return NextResponse.json({
    ok: true,
    serverTime: new Date().toISOString(),
    status: "OK",
    note: auth.via === "GLOBAL_KEY" ? "Authenticated via global API key" : "OK",
  });
}
