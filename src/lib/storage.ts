import fs from "fs";
import path from "path";
import crypto from "crypto";
import { encryptBuffer, decryptBuffer, sha256Hex } from "./crypto";

export function getStorageDir(): string {
  const configured = process.env.CALLSYNC_STORAGE_DIR?.trim();
  const dir = configured
    ? path.resolve(process.cwd(), configured)
    : path.resolve(process.cwd(), "storage", "uploads");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function getBackupDir(): string {
  const configured = process.env.CALLSYNC_BACKUP_DIR?.trim();
  const dir = configured
    ? path.resolve(process.cwd(), configured)
    : path.resolve(process.cwd(), "storage", "backups");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function sanitizeAudioFilename(filename: string): string | null {
  const base = path.basename(filename);
  if (!/^[a-zA-Z0-9._-]+$/.test(base)) return null;
  if (base.includes("..")) return null;
  return base;
}

export function getMimeType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case ".wav":
      return "audio/wav";
    case ".mp3":
      return "audio/mpeg";
    case ".m4a":
      return "audio/mp4";
    case ".amr":
      return "audio/amr";
    case ".ogg":
      return "audio/ogg";
    case ".webm":
      return "audio/webm";
    default:
      return "application/octet-stream";
  }
}

export function saveAudioFile(
  rawBuffer: Buffer,
  extension: string,
  encryptAtRest: boolean
): { filename: string; audioUrl: string; audioHash: string; encrypted: boolean } {
  const storageDir = getStorageDir();
  const safeExt = extension.startsWith(".") ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
  const audioHash = sha256Hex(rawBuffer);
  const filename = `${crypto.randomUUID()}${safeExt}`;
  const targetPath = path.join(storageDir, filename);

  if (encryptAtRest) {
    const encryptedBuf = encryptBuffer(rawBuffer);
    fs.writeFileSync(targetPath, encryptedBuf);
  } else {
    fs.writeFileSync(targetPath, rawBuffer);
  }

  return {
    filename,
    audioUrl: `/api/audio/${filename}`,
    audioHash,
    encrypted: encryptAtRest,
  };
}

export function readAudioFile(filename: string, encrypted: boolean): Buffer | null {
  const safe = sanitizeAudioFilename(filename);
  if (!safe) return null;
  const storageDir = getStorageDir();
  const resolved = path.resolve(storageDir, safe);
  if (!resolved.startsWith(storageDir + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;

  const diskBuf = fs.readFileSync(resolved);
  if (encrypted) {
    return decryptBuffer(diskBuf);
  }
  return diskBuf;
}

/**
 * Generates a real, playable mono 16-bit PCM WAV file simulating call cadence
 * so players can genuinely play, adjust speed (1x/1.5x/2x), and seek to exact timestamps.
 */
export function generateSyntheticCallWav(durationSec: number, seed = 1): Buffer {
  const sampleRate = 8000;
  const safeDuration = Math.max(5, Math.min(300, Math.floor(durationSec)));
  const numSamples = sampleRate * safeDuration;
  const dataSize = numSamples * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // AudioFormat PCM
  buffer.writeUInt16LE(1, 22); // Channels mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // ByteRate
  buffer.writeUInt16LE(2, 32); // BlockAlign
  buffer.writeUInt16LE(16, 34); // BitsPerSample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Simulate gentle two-speaker conversational cadence (alternating soft harmonic tones)
    const turn = Math.floor(t / 4.2) % 2;
    const phrasePos = t % 4.2;
    const syllableGate =
      phrasePos < 3.4 ? Math.max(0, Math.sin(t * 7.5 + seed) * 0.5 + 0.5) : 0.02;
    const baseFreq = turn === 0 ? 185 + (seed % 5) * 12 : 265 + (seed % 4) * 15;
    const pitchMod = 1 + 0.08 * Math.sin(t * 2.1 + seed);
    const tone =
      0.65 * Math.sin(2 * Math.PI * baseFreq * pitchMod * t) +
      0.25 * Math.sin(2 * Math.PI * baseFreq * 2 * pitchMod * t);
    const sample = Math.max(-1, Math.min(1, tone * syllableGate * 0.12));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}
