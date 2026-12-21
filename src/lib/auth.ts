import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { prisma } from "./db";
import { generateSecureToken, sha256Hex } from "./crypto";
import { resolvePermissions, type Permissions } from "./permissions";

export const SESSION_COOKIE_NAME = "callsync_session";
const SESSION_TTL_DAYS = 14;

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: string;
  permissions: Permissions;
  isImpliedLocalDemo?: boolean;
}

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const token = generateSecureToken(32);
  const tokenHash = sha256Hex(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await prisma.session.create({
    data: { tokenHash, userId, expiresAt },
  });
  return { token, expiresAt };
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: sha256Hex(token) } }).catch(() => {});
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (token) {
      const session = await prisma.session.findUnique({
        where: { tokenHash: sha256Hex(token) },
        include: { user: true },
      });
      if (session && session.expiresAt > new Date() && session.user.active) {
        return {
          id: session.user.id,
          email: session.user.email,
          name: session.user.name,
          role: session.user.role,
          permissions: resolvePermissions(session.user.role, session.user.permissionsJson),
        };
      }
    }
  } catch {
    // Fallback below if cookies context unavailable
  }

  // In local development, allow frictionless out-of-the-box access unless CALLSYNC_REQUIRE_AUTH=true.
  const requireAuth =
    process.env.CALLSYNC_REQUIRE_AUTH === "true" ||
    process.env.NODE_ENV === "production";
  if (!requireAuth) {
    const fallbackAdmin = await prisma.user.findFirst({
      where: { role: "ADMIN", active: true },
      orderBy: { createdAt: "asc" },
    });
    if (fallbackAdmin) {
      return {
        id: fallbackAdmin.id,
        email: fallbackAdmin.email,
        name: fallbackAdmin.name,
        role: fallbackAdmin.role,
        permissions: resolvePermissions(fallbackAdmin.role, fallbackAdmin.permissionsJson),
        isImpliedLocalDemo: true,
      };
    }
  }
  return null;
}

export function unauthorizedResponse() {
  return NextResponse.json({ error: "Authentication required" }, { status: 401 });
}

export function forbiddenResponse(message = "Insufficient permissions") {
  return NextResponse.json({ error: message }, { status: 403 });
}

export interface DeviceAuthResult {
  authenticated: boolean;
  via: "DEVICE" | "GLOBAL_KEY" | "SESSION" | "LOCAL_DEV" | "NONE";
  deviceId?: string;
  deviceName?: string;
  assignedUserId?: string | null;
  error?: string;
}

/**
 * Authenticates Android / external API requests via x-api-key or Authorization Bearer header,
 * falling back to web session cookies for browser uploads.
 */
export async function authenticateUploadRequest(request: Request): Promise<DeviceAuthResult> {
  const headerKey =
    request.headers.get("x-api-key")?.trim() ||
    (request.headers.get("authorization")?.startsWith("Bearer ")
      ? request.headers.get("authorization")!.slice(7).trim()
      : "");

  if (headerKey) {
    const keyHash = sha256Hex(headerKey);
    const device = await prisma.device.findUnique({ where: { apiKeyHash: keyHash } });
    if (device) {
      if (device.status !== "ACTIVE") {
        return { authenticated: false, via: "NONE", error: "Device token has been revoked" };
      }
      await prisma.device
        .update({ where: { id: device.id }, data: { lastSyncAt: new Date() } })
        .catch(() => {});
      return {
        authenticated: true,
        via: "DEVICE",
        deviceId: device.id,
        deviceName: device.name,
        assignedUserId: device.assignedUserId,
      };
    }

    const settings = await prisma.appSetting.findUnique({ where: { id: "default" } });
    if (settings?.apiKeyHash && settings.apiKeyHash === keyHash) {
      return { authenticated: true, via: "GLOBAL_KEY", deviceName: "Global Android Key" };
    }

    return { authenticated: false, via: "NONE", error: "Invalid API key or device token" };
  }

  const user = await getCurrentUser();
  if (user) {
    return {
      authenticated: true,
      via: user.isImpliedLocalDemo ? "LOCAL_DEV" : "SESSION",
      assignedUserId: user.id,
      deviceName: "Web Browser Upload",
    };
  }

  return { authenticated: false, via: "NONE", error: "Authentication or x-api-key required" };
}
