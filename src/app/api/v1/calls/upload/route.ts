import path from "path";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { authenticateUploadRequest } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { sha256Hex } from "@/lib/crypto";
import { normalizePhone } from "@/lib/format";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { getOrCreateSettings } from "@/lib/settings";
import { saveAudioFile } from "@/lib/storage";
import { ALLOWED_AUDIO_EXTENSIONS, MAX_AUDIO_BYTES } from "@/lib/validation";

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`upload:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limit exceeded. Retry shortly." }, { status: 429 });
  }

  const auth = await authenticateUploadRequest(request);
  if (!auth.authenticated) {
    return NextResponse.json({ error: auth.error || "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const phoneRaw = String(formData.get("phone_number") || formData.get("phoneNumber") || "").trim();
    const directionRaw = String(formData.get("direction") || "INBOUND").toUpperCase();
    const durationRaw = Number(formData.get("duration_sec") || formData.get("durationSec") || 0);
    const simSlotRaw = Number(formData.get("sim_slot") || formData.get("simSlot") || 1);
    const timestampRaw = formData.get("timestamp") ? String(formData.get("timestamp")) : null;
    const idempotencyKeyRaw = String(
      request.headers.get("idempotency-key") ||
        formData.get("idempotency_key") ||
        formData.get("idempotencyKey") ||
        ""
    ).trim();
    const consentRaw = formData.get("recording_consent") ?? formData.get("recordingConsent");
    const recordingConsent = consentRaw === null ? true : String(consentRaw) !== "false";
    const consentNote = String(formData.get("consent_note") || "").trim() || null;

    if (!phoneRaw) {
      return NextResponse.json({ error: "phone_number is required" }, { status: 400 });
    }
    const phoneNumber = normalizePhone(phoneRaw);
    if (!phoneNumber) {
      return NextResponse.json({ error: "Valid phone_number is required" }, { status: 400 });
    }

    const direction = ["INBOUND", "OUTBOUND", "MISSED"].includes(directionRaw)
      ? directionRaw
      : "INBOUND";
    const durationSec = Number.isFinite(durationRaw) ? Math.max(0, Math.floor(durationRaw)) : 0;
    const simSlot = Number.isFinite(simSlotRaw) ? Math.max(1, Math.min(4, Math.floor(simSlotRaw))) : 1;
    const callTimestamp = timestampRaw && !Number.isNaN(Date.parse(timestampRaw))
      ? new Date(timestampRaw)
      : new Date();

    const settings = await getOrCreateSettings();

    // 1. Offline Android idempotency check
    if (idempotencyKeyRaw) {
      const existingByIdem = await prisma.callRecord.findUnique({
        where: { idempotencyKey: idempotencyKeyRaw },
      });
      if (existingByIdem) {
        return NextResponse.json({
          duplicate: true,
          reason: "idempotency_key",
          call: existingByIdem,
        });
      }
    }

    let audioUrl: string | null = null;
    let audioHash: string | null = null;
    let audioEncrypted = false;

    if (file && file instanceof File && file.size > 0) {
      if (file.size > MAX_AUDIO_BYTES) {
        return NextResponse.json(
          { error: `Audio exceeds maximum allowed size (${MAX_AUDIO_BYTES / (1024 * 1024)} MB)` },
          { status: 400 }
        );
      }
      const ext = path.extname(file.name || ".wav").toLowerCase() || ".wav";
      if (!ALLOWED_AUDIO_EXTENSIONS.has(ext)) {
        return NextResponse.json(
          {
            error: `Unsupported audio format '${ext}'. Allowed: ${Array.from(ALLOWED_AUDIO_EXTENSIONS).join(", ")}`,
          },
          { status: 400 }
        );
      }

      if (settings.requireConsent && !recordingConsent) {
        return NextResponse.json(
          { error: "Recording consent confirmation is required by workspace policy." },
          { status: 400 }
        );
      }

      const rawBuffer = Buffer.from(await file.arrayBuffer());
      const hash = sha256Hex(rawBuffer);

      // 2. Duplicate audio file prevention
      const dupAudio = await prisma.callRecord.findFirst({
        where: { audioHash: hash },
        select: { id: true, phoneNumber: true, createdAt: true },
      });
      if (dupAudio && formData.get("allow_duplicate") !== "true") {
        return NextResponse.json(
          {
            duplicate: true,
            reason: "audio_hash",
            existingCallId: dupAudio.id,
            error: "Duplicate recording detected — this audio file was already uploaded.",
          },
          { status: 409 }
        );
      }

      const saved = saveAudioFile(rawBuffer, ext, Boolean(settings.encryptAudioAtRest));
      audioUrl = saved.audioUrl;
      audioHash = saved.audioHash;
      audioEncrypted = saved.encrypted;
    }

    // Match existing Lead automatically by normalized phone
    const existingLead = await prisma.lead.findUnique({
      where: { phone: phoneNumber },
      select: { id: true, ownerId: true },
    });

    // Respect minimum duration filter for short hang-ups (missed calls always kept for review)
    const belowMinDuration =
      direction !== "MISSED" &&
      durationSec > 0 &&
      durationSec < settings.minCallDurationSec;

    const call = await prisma.callRecord.create({
      data: {
        leadId: existingLead?.id ?? null,
        assignedUserId: auth.assignedUserId ?? existingLead?.ownerId ?? null,
        deviceId: auth.deviceId ?? null,
        phoneNumber,
        direction,
        durationSec,
        simSlot,
        audioUrl,
        audioHash,
        audioEncrypted,
        idempotencyKey: idempotencyKeyRaw || null,
        recordingConsent,
        consentNote,
        isPersonal: false,
        status: belowMinDuration ? "IGNORED" : direction === "MISSED" ? "NEEDS_REVIEW" : "QUEUED",
        syncStatus: "SYNCED",
        intent: direction === "MISSED" ? "MISSED_CALL" : "UNKNOWN",
        summary: belowMinDuration
          ? `Skipped AI processing (duration ${durationSec}s < minimum ${settings.minCallDurationSec}s filter).`
          : direction === "MISSED"
            ? "Missed call recorded — callback recommended."
            : null,
        callTimestamp,
      },
    });

    await logAudit({
      userId: auth.assignedUserId ?? null,
      actorLabel: auth.deviceName || "Upload Client",
      action: "CALL_UPLOAD",
      entityType: "CallRecord",
      entityId: call.id,
      metadata: {
        phoneNumber,
        direction,
        durationSec,
        simSlot,
        via: auth.via,
        encrypted: audioEncrypted,
      },
      ipAddress: ip,
    });

    return NextResponse.json(
      {
        call,
        belowMinDuration,
        minCallDurationSec: settings.minCallDurationSec,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[calls/upload]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload failed" },
      { status: 500 }
    );
  }
}
