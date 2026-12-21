import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";

// Cached fallback key derived strictly once per process for local dev when no env var is set.
let devFallbackKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const raw = process.env.CALLSYNC_ENCRYPTION_KEY?.trim();
  if (raw && raw.length >= 32) {
    // Support 64-char hex directly or derive 32 bytes via SHA-256
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, "hex");
    }
    return crypto.createHash("sha256").update(raw).digest();
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "CALLSYNC_ENCRYPTION_KEY must be set (32+ chars or 64 hex chars) in production."
    );
  }
  if (!devFallbackKey) {
    devFallbackKey = crypto
      .createHash("sha256")
      .update("callsync-local-dev-only-key-do-not-use-in-prod")
      .digest();
  }
  return devFallbackKey;
}

export function isStrongEncryptionConfigured(): boolean {
  const raw = process.env.CALLSYNC_ENCRYPTION_KEY?.trim();
  return Boolean(raw && raw.length >= 32);
}

/**
 * Encrypts a UTF-8 string using AES-256-GCM.
 * Returns base64 payload: iv (12B) | tag (16B) | ciphertext.
 */
export function encryptText(plaintext: string): string {
  if (!plaintext) return "";
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptText(payload: string): string {
  if (!payload) return "";
  try {
    const key = getEncryptionKey();
    const buf = Buffer.from(payload, "base64");
    if (buf.length < 28) return "";
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const data = buf.subarray(28);
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString(
      "utf8"
    );
  } catch {
    return "";
  }
}

export function encryptBuffer(input: Buffer): Buffer {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptBuffer(payload: Buffer): Buffer {
  const key = getEncryptionKey();
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const data = payload.subarray(28);
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

export function sha256Hex(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateSecureToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

export function generateApiKey(prefix = "cs_live_"): string {
  return `${prefix}${crypto.randomBytes(24).toString("hex")}`;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}
