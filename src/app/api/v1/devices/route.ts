import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { generateApiKey, sha256Hex } from "@/lib/crypto";
import { RegisterDeviceSchema, safeJsonParse } from "@/lib/validation";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const devices = await prisma.device.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      assignedUser: { select: { id: true, name: true, email: true, role: true } },
      _count: { select: { calls: true } },
    },
  });

  return NextResponse.json({
    devices: devices.map((d) => ({
      id: d.id,
      name: d.name,
      deviceIdentifier: d.deviceIdentifier,
      keyPrefix: d.keyPrefix,
      simSlots: safeJsonParse(d.simSlotsJson, []),
      assignedUser: d.assignedUser,
      status: d.status,
      appVersion: d.appVersion,
      pendingQueueCount: d.pendingQueueCount,
      lastSyncAt: d.lastSyncAt,
      revokedAt: d.revokedAt,
      callCount: d._count.calls,
      createdAt: d.createdAt,
    })),
  });
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageDevices) {
    return forbiddenResponse("You do not have permission to register devices.");
  }

  const body = await request.json().catch(() => null);
  const parsed = RegisterDeviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid device payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.device.findUnique({
    where: { deviceIdentifier: parsed.data.deviceIdentifier },
  });
  if (existing) {
    return NextResponse.json(
      { error: "A device with this identifier is already registered." },
      { status: 409 }
    );
  }

  const plainToken = generateApiKey("cs_dev_");
  const device = await prisma.device.create({
    data: {
      name: parsed.data.name,
      deviceIdentifier: parsed.data.deviceIdentifier,
      apiKeyHash: sha256Hex(plainToken),
      keyPrefix: plainToken.slice(0, 14),
      simSlotsJson: JSON.stringify(
        parsed.data.simSlots ?? [
          { slot: 1, label: "SIM 1 (Primary)" },
          { slot: 2, label: "SIM 2 (Secondary)" },
        ]
      ),
      assignedUserId: parsed.data.assignedUserId ?? user.id,
      appVersion: parsed.data.appVersion || "1.0.0",
      status: "ACTIVE",
    },
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "DEVICE_REGISTERED",
    entityType: "Device",
    entityId: device.id,
    metadata: { name: device.name, deviceIdentifier: device.deviceIdentifier },
  });

  return NextResponse.json(
    {
      ok: true,
      device: {
        ...device,
        simSlots: safeJsonParse(device.simSlotsJson, []),
      },
      // Shown once upon creation; only SHA-256 hash is stored in DB.
      deviceToken: plainToken,
    },
    { status: 201 }
  );
}
