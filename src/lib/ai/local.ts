import { execFile } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { promisify } from "util";
import {
  AIExtractionOutputSchema,
  type AIProcessInput,
  type AIProcessResult,
  type AISettingsConfig,
} from "./types";

const execFileAsync = promisify(execFile);

interface WhisperSegment {
  speaker?: string;
  text: string;
  start?: number;
  end?: number;
  startSec?: number;
  endSec?: number;
}

async function transcribeWithWhisper(
  audioBuffer: Buffer,
  filename: string,
  config: AISettingsConfig
): Promise<{ text: string; language: string; segments: WhisperSegment[] }> {
  if (config.whisperMode === "CLI") {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "callsync-whisper-"));
    const safeName = path.basename(filename || "audio.wav").replace(/[^a-zA-Z0-9._-]/g, "_");
    const audioPath = path.join(tmpDir, safeName);
    try {
      fs.writeFileSync(audioPath, audioBuffer);
      const { stdout } = await execFileAsync(
        config.whisperCliPath || "faster-whisper",
        [audioPath, "--output_format", "json", "--vad_filter", "true"],
        { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 }
      );
      const parsed = JSON.parse(stdout) as {
        text?: string;
        language?: string;
        segments?: WhisperSegment[];
      };
      return {
        text: parsed.text || "",
        language: parsed.language || "unknown",
        segments: parsed.segments || [],
      };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  // HTTP Faster-Whisper microservice mode
  if (!config.whisperEndpoint) {
    throw new Error("Whisper HTTP endpoint is not configured.");
  }
  const formData = new FormData();
  const bytes = new Uint8Array(audioBuffer);
  formData.append(
    "file",
    new Blob([bytes], { type: "application/octet-stream" }),
    filename || "audio.wav"
  );
  const res = await fetch(config.whisperEndpoint, {
    method: "POST",
    body: formData,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    throw new Error(`Whisper server returned HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    text?: string;
    language?: string;
    segments?: WhisperSegment[];
  };
  return {
    text: data.text || "",
    language: data.language || "unknown",
    segments: data.segments || [],
  };
}

export async function runLocalAI(
  input: AIProcessInput,
  config: AISettingsConfig
): Promise<AIProcessResult> {
  try {
    if (!input.audioBuffer || input.audioBuffer.length === 0) {
      return {
        ok: false,
        engine: "LOCAL",
        error: "No audio file attached for transcription. Please review manually or upload audio.",
      };
    }

    const transcription = await transcribeWithWhisper(
      input.audioBuffer,
      input.audioFilename || "call.wav",
      config
    );

    if (!transcription.text.trim()) {
      return {
        ok: false,
        engine: "LOCAL",
        error: "Transcription returned empty speech. Retry or fill fields manually.",
      };
    }

    const systemPrompt = `You are CallSync CRM's strict B2B call extraction assistant for Indian wholesale & industrial sales calls in Hindi, English, and Hinglish.
RULES:
- NEVER invent or fabricate firm names, addresses, prices, quantities, or GSTINs. Leave empty string "" or 0 if not explicitly spoken or present in known CRM context.
- Differentiate priceType strictly:
  - CUSTOMER_REQUESTED: price asked/proposed by customer
  - NEGOTIATED: rate countered/discussed back and forth
  - CONFIRMED: mutually agreed final price
  - QUOTED_BY_US: rate quoted by our sales rep
- Flag needsVerification=true whenever a price, quantity, or spec is uncertain, mumbled, or lacks confirmation.
- Include exact audioTimestampSec for each line item when mentioned.
- Classify personal/non-business calls as intent="PERSONAL" and isPersonal=true.
- Provide honest field-level confidence scores between 0.0 and 1.0.
- Return STRICT JSON matching the requested schema.`;

    const userPrompt = `KNOWN CUSTOMER CONTEXT (from CRM history):
${input.customerContextText || "No prior history for this phone number."}

CALL METADATA:
Phone: ${input.phoneNumber}
Direction: ${input.direction}
Duration: ${input.durationSec}s
Detected Language: ${transcription.language}

TRANSCRIPT:
${transcription.text}

Return JSON with keys: firmName, contactName, billingName, deliveryAddress, city, intent (QUOTATION_REQUEST|NEW_ORDER|FOLLOW_UP|PERSONAL|MISSED_CALL|UNKNOWN), isPersonal (boolean), language (en|hi|hinglish|unknown), summary, followUpPromise (string|null), followUpDueAt (ISO string|null), confidenceScore (0-1), fieldConfidence ({firmName,billingName,deliveryAddress,intent,followUpPromise,overall}), lineItems ([{productName,sizeOrSpec,quantity,unit,unitPrice,priceType,confidence,needsVerification,audioTimestampSec}]).`;

    const ollamaRes = await fetch(`${config.ollamaUrl.replace(/\/$/, "")}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: config.ollamaModel || "qwen2.5:7b",
        stream: false,
        format: "json",
        options: { temperature: 0.1 },
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    });

    if (!ollamaRes.ok) {
      throw new Error(`Ollama returned HTTP ${ollamaRes.status}`);
    }

    const ollamaJson = (await ollamaRes.json()) as {
      message?: { content?: string };
    };
    const rawContent = ollamaJson.message?.content;
    if (!rawContent) {
      throw new Error("Ollama returned empty JSON content.");
    }

    const parsedObj = JSON.parse(rawContent) as Record<string, unknown>;
    const normalizedSegments = transcription.segments.map((seg, i) => ({
      speaker: seg.speaker || (i % 2 === 0 ? "CUSTOMER" : "REP"),
      text: seg.text,
      startSec: Number(seg.startSec ?? seg.start ?? 0),
      endSec: Number(seg.endSec ?? seg.end ?? 0),
    }));

    const validated = AIExtractionOutputSchema.safeParse({
      ...parsedObj,
      transcript:
        normalizedSegments.length > 0
          ? normalizedSegments
          : [{ speaker: "CUSTOMER", text: transcription.text, startSec: 0, endSec: input.durationSec }],
    });

    if (!validated.success) {
      return {
        ok: false,
        engine: "LOCAL",
        error: `AI output did not match strict schema: ${validated.error.issues[0]?.message ?? "invalid JSON"}`,
      };
    }

    return { ok: true, engine: "LOCAL", data: validated.data };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Local AI engine unreachable";
    return {
      ok: false,
      engine: "LOCAL",
      error: `Local AI failed (${message}). You can retry, switch to Demo Mock Mode in Settings, or fill details manually.`,
    };
  }
}

export async function probeLocalAI(config: AISettingsConfig): Promise<{
  ollama: { ok: boolean; models: string[]; error?: string };
  whisper: { ok: boolean; mode: string; error?: string };
}> {
  // Probe Ollama
  let ollamaResult: { ok: boolean; models: string[]; error?: string } = {
    ok: false,
    models: [],
  };
  try {
    const res = await fetch(`${config.ollamaUrl.replace(/\/$/, "")}/api/tags`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      ollamaResult = { ok: false, models: [], error: `HTTP ${res.status}` };
    } else {
      const json = (await res.json()) as { models?: { name: string }[] };
      ollamaResult = {
        ok: true,
        models: (json.models || []).map((m) => m.name),
      };
    }
  } catch (err) {
    ollamaResult = {
      ok: false,
      models: [],
      error: err instanceof Error ? err.message : "Unreachable",
    };
  }

  // Probe Whisper
  let whisperResult: { ok: boolean; mode: string; error?: string } = {
    ok: false,
    mode: config.whisperMode,
  };
  if (config.whisperMode === "CLI") {
    try {
      await execFileAsync(config.whisperCliPath || "faster-whisper", ["--help"], {
        timeout: 4000,
      });
      whisperResult = { ok: true, mode: "CLI" };
    } catch {
      whisperResult = {
        ok: false,
        mode: "CLI",
        error: `Command '${config.whisperCliPath || "faster-whisper"}' not found in PATH`,
      };
    }
  } else {
    try {
      const endpoint = config.whisperEndpoint || "http://127.0.0.1:8000/transcribe";
      const baseUrl = new URL(endpoint);
      const healthUrl = `${baseUrl.origin}/health`;
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(3000) });
      whisperResult = res.ok
        ? { ok: true, mode: "HTTP" }
        : { ok: false, mode: "HTTP", error: `HTTP ${res.status} at ${healthUrl}` };
    } catch (err) {
      whisperResult = {
        ok: false,
        mode: "HTTP",
        error: err instanceof Error ? err.message : "Unreachable",
      };
    }
  }

  return { ollama: ollamaResult, whisper: whisperResult };
}
