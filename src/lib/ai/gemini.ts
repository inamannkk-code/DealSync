import path from "path";
import {
  AIExtractionOutputSchema,
  type AIProcessInput,
  type AIProcessResult,
} from "./types";

const PRIMARY_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash";
const FALLBACK_MODEL =
  process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite";

function inferAudioMimeType(filename: string | null | undefined): string {
  const ext = path.extname(filename || ".wav").toLowerCase();
  switch (ext) {
    case ".wav":
      return "audio/wav";
    case ".mp3":
      return "audio/mp3";
    case ".m4a":
    case ".mp4":
      return "audio/mp4";
    case ".ogg":
      return "audio/ogg";
    case ".webm":
      return "audio/webm";
    case ".amr":
      return "audio/amr";
    default:
      return "audio/wav";
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(header: string | null, attempt: number): number {
  if (header) {
    const secs = Number(header);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(secs * 1000, 6000);
    }
  }
  return Math.min(1200 * Math.pow(2, attempt), 5000);
}

const CALLSYNC_SYSTEM_PROMPT = `You are CallSync CRM's strict B2B call-intelligence extraction engine for Indian wholesale, manufacturing, and distribution sales calls in Hindi, English, and Hinglish.

STRICT ACCURACY RULES:
1. NEVER invent, guess, or fabricate business information (firmName, contactName, billingName, deliveryAddress, city, product names, quantities, prices, or follow-up commitments).
2. If a field is NOT explicitly spoken in the call audio AND NOT present in the provided CRM history, return null (for followUpPromise/followUpDueAt/audioTimestampSec), "" (for text fields), or [] (for lineItems/transcript).
3. Differentiate priceType strictly:
   - "CUSTOMER_REQUESTED": price proposed, asked, or countered by the customer
   - "NEGOTIATED": price discussed back-and-forth without final sign-off
   - "CONFIRMED": mutually agreed final order price
   - "QUOTED_BY_US": price quoted by our sales representative
4. Set needsVerification = true whenever a price, quantity, or spec is missing, unclear, background-noisy, or not explicitly confirmed.
5. For every extracted line item, set audioTimestampSec to the integer second in the audio where it was discussed (or null if unknown).
6. For followUpDueAt, emit an ISO-8601 timestamp ONLY when a specific date/time/day was promised on the call (resolved relative to the current date provided); otherwise return null.
7. Classify non-business / family / personal calls as intent="PERSONAL" and isPersonal=true with lineItems=[].
8. Provide honest confidenceScore and fieldConfidence values between 0.0 and 1.0.
9. Provide a speaker-labeled transcript in the original spoken language (Hindi/English/Hinglish, Roman script preferred for Hinglish clarity) with accurate startSec and endSec timestamps.
10. Return STRICT JSON ONLY matching the exact schema requested.`;

function buildUserPrompt(input: AIProcessInput): string {
  const todayIso = new Date().toISOString();
  return `CURRENT TIMESTAMP: ${todayIso}
CALL METADATA:
- Phone: ${input.phoneNumber}
- Direction: ${input.direction}
- Duration: ${input.durationSec}s
- Audio file: ${input.audioFilename || "none"}

EXISTING CUSTOMER ORDER HISTORY (from CRM — use to recognize repeat customers & "same order as last time" references, do NOT assume new order unless spoken):
${input.customerContextText || "No prior history for this phone number."}

Return a JSON object with this exact shape:
{
  "firmName": string | null,
  "contactName": string | null,
  "billingName": string | null,
  "deliveryAddress": string | null,
  "city": string | null,
  "intent": "QUOTATION_REQUEST" | "NEW_ORDER" | "FOLLOW_UP" | "PERSONAL" | "MISSED_CALL" | "UNKNOWN",
  "isPersonal": boolean,
  "language": "en" | "hi" | "hinglish" | "unknown",
  "summary": string,
  "followUpPromise": string | null,
  "followUpDueAt": string | null,
  "confidenceScore": number,
  "fieldConfidence": {
    "firmName": number,
    "billingName": number,
    "deliveryAddress": number,
    "intent": number,
    "followUpPromise": number,
    "overall": number
  },
  "transcript": [
    {
      "speaker": "CUSTOMER" | "REP",
      "text": string,
      "startSec": number,
      "endSec": number,
      "highlights": string[]
    }
  ],
  "lineItems": [
    {
      "productName": string,
      "sizeOrSpec": string | null,
      "quantity": number,
      "unit": string | null,
      "unitPrice": number | null,
      "priceType": "CUSTOMER_REQUESTED" | "NEGOTIATED" | "CONFIRMED" | "QUOTED_BY_US",
      "confidence": number,
      "needsVerification": boolean,
      "audioTimestampSec": number | null
    }
  ]
}`;
}

function normalizeGeminiJson(raw: Record<string, unknown>): Record<string, unknown> {
  const rawItems = Array.isArray(raw.lineItems) ? raw.lineItems : [];
  const lineItems = rawItems
    .filter((it): it is Record<string, unknown> => Boolean(it && typeof it === "object"))
    .filter((it) => typeof it.productName === "string" && it.productName.trim().length > 0)
    .map((it) => {
      const qty = Number(it.quantity);
      const priceMissing = it.unitPrice === null || it.unitPrice === undefined || it.unitPrice === "";
      const price = priceMissing ? 0 : Number(it.unitPrice);
      const tsRaw = it.audioTimestampSec;
      const ts =
        tsRaw === null || tsRaw === undefined || !Number.isFinite(Number(tsRaw))
          ? null
          : Math.max(0, Math.round(Number(tsRaw)));

      const validPriceTypes = new Set([
        "CUSTOMER_REQUESTED",
        "NEGOTIATED",
        "CONFIRMED",
        "QUOTED_BY_US",
        "ASKED_BY_CUSTOMER",
      ]);
      const priceType =
        typeof it.priceType === "string" && validPriceTypes.has(it.priceType)
          ? it.priceType
          : "QUOTED_BY_US";

      return {
        productName: String(it.productName).trim(),
        sizeOrSpec: typeof it.sizeOrSpec === "string" ? it.sizeOrSpec : "",
        quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
        unit: typeof it.unit === "string" && it.unit.trim() ? it.unit.trim() : "pcs",
        unitPrice: Number.isFinite(price) && price >= 0 ? price : 0,
        priceType,
        confidence:
          typeof it.confidence === "number"
            ? Math.max(0, Math.min(1, it.confidence))
            : priceMissing
              ? 0.4
              : 0.8,
        needsVerification: Boolean(it.needsVerification) || priceMissing,
        audioTimestampSec: ts,
      };
    });

  const rawTranscript = Array.isArray(raw.transcript) ? raw.transcript : [];
  const transcript = rawTranscript
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    .filter((s) => typeof s.text === "string" && s.text.trim().length > 0)
    .map((s) => ({
      speaker: typeof s.speaker === "string" ? s.speaker : "CUSTOMER",
      text: String(s.text).trim(),
      startSec: Number.isFinite(Number(s.startSec)) ? Math.max(0, Number(s.startSec)) : 0,
      endSec: Number.isFinite(Number(s.endSec)) ? Math.max(0, Number(s.endSec)) : 0,
      highlights: Array.isArray(s.highlights)
        ? s.highlights.filter((h): h is string => typeof h === "string")
        : undefined,
    }));

  const rawFieldConf =
    raw.fieldConfidence && typeof raw.fieldConfidence === "object"
      ? (raw.fieldConfidence as Record<string, unknown>)
      : {};
  const clamp = (v: unknown) =>
    typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : undefined;

  return {
    firmName: typeof raw.firmName === "string" ? raw.firmName : "",
    contactName: typeof raw.contactName === "string" ? raw.contactName : "",
    billingName: typeof raw.billingName === "string" ? raw.billingName : "",
    deliveryAddress: typeof raw.deliveryAddress === "string" ? raw.deliveryAddress : "",
    city: typeof raw.city === "string" ? raw.city : "",
    intent: raw.intent || "UNKNOWN",
    isPersonal: Boolean(raw.isPersonal),
    language:
      raw.language === "en" || raw.language === "hi" || raw.language === "hinglish"
        ? raw.language
        : "unknown",
    summary: typeof raw.summary === "string" ? raw.summary : "",
    followUpPromise:
      typeof raw.followUpPromise === "string" && raw.followUpPromise.trim()
        ? raw.followUpPromise.trim()
        : null,
    followUpDueAt:
      typeof raw.followUpDueAt === "string" && !Number.isNaN(Date.parse(raw.followUpDueAt))
        ? raw.followUpDueAt
        : null,
    confidenceScore: clamp(raw.confidenceScore) ?? 0.65,
    fieldConfidence: {
      ...(clamp(rawFieldConf.firmName) !== undefined ? { firmName: clamp(rawFieldConf.firmName) } : {}),
      ...(clamp(rawFieldConf.billingName) !== undefined ? { billingName: clamp(rawFieldConf.billingName) } : {}),
      ...(clamp(rawFieldConf.deliveryAddress) !== undefined ? { deliveryAddress: clamp(rawFieldConf.deliveryAddress) } : {}),
      ...(clamp(rawFieldConf.intent) !== undefined ? { intent: clamp(rawFieldConf.intent) } : {}),
      ...(clamp(rawFieldConf.followUpPromise) !== undefined ? { followUpPromise: clamp(rawFieldConf.followUpPromise) } : {}),
      ...(clamp(rawFieldConf.overall) !== undefined ? { overall: clamp(rawFieldConf.overall) } : {}),
    },
    transcript,
    lineItems,
  };
}

interface GeminiAttemptResult {
  ok: boolean;
  status: number;
  text?: string;
  error?: string;
  retryAfterMs?: number;
}

async function callGeminiModel(
  model: string,
  apiKey: string,
  prompt: string,
  audioBuffer?: Buffer | null,
  audioFilename?: string | null
): Promise<GeminiAttemptResult> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const parts: Record<string, unknown>[] = [];
  if (audioBuffer && audioBuffer.length > 0) {
    parts.push({
      inlineData: {
        mimeType: inferAudioMimeType(audioFilename),
        data: audioBuffer.toString("base64"),
      },
    });
  }
  parts.push({ text: prompt });

  const body = {
    systemInstruction: {
      parts: [{ text: CALLSYNC_SYSTEM_PROMPT }],
    },
    contents: [{ role: "user", parts }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: "application/json",
    },
  };

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(90_000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let detail = `HTTP ${res.status}`;
      try {
        const parsedErr = JSON.parse(errText) as { error?: { message?: string } };
        if (parsedErr.error?.message) detail = `${detail}: ${parsedErr.error.message}`;
      } catch {
        if (errText) detail = `${detail}: ${errText.slice(0, 160)}`;
      }
      return {
        ok: false,
        status: res.status,
        error: detail,
        retryAfterMs: parseRetryAfterMs(res.headers.get("retry-after"), 0),
      };
    }

    const json = (await res.json()) as {
      candidates?: {
        content?: { parts?: { text?: string }[] };
        finishReason?: string;
      }[];
    };
    const rawText = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || "")
      .join("")
      .trim();

    if (!rawText) {
      return {
        ok: false,
        status: 502,
        error: `Gemini (${model}) returned empty JSON output.`,
      };
    }
    return { ok: true, status: 200, text: rawText };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : "Network error calling Gemini API",
    };
  }
}

export async function runGeminiFreeAI(input: AIProcessInput): Promise<AIProcessResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      engine: "GEMINI_FREE",
      error:
        "GEMINI_API_KEY is missing in .env.local. Add your free-tier Google AI Studio key, or switch to LOCAL / DEMO_MOCK mode.",
    };
  }

  // Missed call with zero audio doesn't need a Gemini quota call
  if (input.direction === "MISSED" && (!input.audioBuffer || input.audioBuffer.length === 0)) {
    return {
      ok: true,
      engine: "GEMINI_FREE",
      modelUsed: "metadata-only",
      data: {
        firmName: input.existingFirmName || "",
        contactName: input.existingContactName || "",
        billingName: input.existingFirmName || "",
        deliveryAddress: input.existingAddress || "",
        city: "",
        intent: "MISSED_CALL",
        isPersonal: false,
        language: "unknown",
        summary: "Missed call — no audio recording attached. Schedule callback.",
        followUpPromise: "Return missed call and qualify requirement",
        followUpDueAt: null,
        confidenceScore: 1,
        fieldConfidence: { intent: 1, overall: 1 },
        transcript: [],
        lineItems: [],
      },
    };
  }

  if (!input.audioBuffer || input.audioBuffer.length === 0) {
    return {
      ok: false,
      engine: "GEMINI_FREE",
      error: "No audio file attached for Gemini extraction. Please review manually or upload audio.",
    };
  }

  const prompt = buildUserPrompt(input);
  const modelsToTry =
    FALLBACK_MODEL && FALLBACK_MODEL !== PRIMARY_MODEL
      ? [PRIMARY_MODEL, FALLBACK_MODEL]
      : [PRIMARY_MODEL];

  let lastError = "Gemini API request failed.";
  let hitRateLimit = false;

  for (const model of modelsToTry) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await callGeminiModel(
        model,
        apiKey,
        prompt,
        input.audioBuffer,
        input.audioFilename
      );

      if (res.ok && res.text) {
        try {
          const parsedObj = JSON.parse(res.text) as Record<string, unknown>;
          const normalized = normalizeGeminiJson(parsedObj);
          const validated = AIExtractionOutputSchema.safeParse(normalized);
          if (!validated.success) {
            return {
              ok: false,
              engine: "GEMINI_FREE",
              modelUsed: model,
              error: `Gemini output failed schema validation: ${validated.error.issues[0]?.message ?? "invalid JSON"}`,
            };
          }
          return {
            ok: true,
            engine: "GEMINI_FREE",
            modelUsed: model,
            data: validated.data,
          };
        } catch {
          return {
            ok: false,
            engine: "GEMINI_FREE",
            modelUsed: model,
            error: `Gemini (${model}) returned malformed JSON. Retry or review manually.`,
          };
        }
      }

      lastError = res.error || lastError;
      if (res.status === 429) {
        hitRateLimit = true;
        if (attempt === 0) {
          await sleep(res.retryAfterMs ?? parseRetryAfterMs(null, attempt));
          continue;
        }
        // Exhausted retries on primary model -> fall through to fallback model
        break;
      }
      if (res.status === 503 && attempt === 0) {
        await sleep(parseRetryAfterMs(null, attempt));
        continue;
      }
      if (res.status === 404 || res.status === 400 || res.status === 503) {
        // Model unavailable or overloaded -> try fallback model
        break;
      }
      // Fatal auth/quota error (401/403) — stop immediately
      if (res.status === 401 || res.status === 403) {
        return {
          ok: false,
          engine: "GEMINI_FREE",
          modelUsed: model,
          error: `Gemini authentication failed (${lastError}). Verify GEMINI_API_KEY in .env.local.`,
        };
      }
      break;
    }
  }

  return {
    ok: false,
    engine: "GEMINI_FREE",
    rateLimited: hitRateLimit,
    error: hitRateLimit
      ? `Gemini free-tier rate limit (429) reached after retrying ${modelsToTry.join(" -> ")}. You can retry in a moment or fill details manually.`
      : `Gemini extraction failed (${lastError}). You can retry or fill details manually.`,
  };
}

export async function probeGeminiFree(): Promise<{
  ok: boolean;
  configured: boolean;
  primaryModel: string;
  fallbackModel: string;
  error?: string;
}> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      configured: false,
      primaryModel: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
      error: "GEMINI_API_KEY not set in .env.local",
    };
  }
  try {
    const res = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models",
      {
        headers: { "x-goog-api-key": apiKey },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) {
      return {
        ok: false,
        configured: true,
        primaryModel: PRIMARY_MODEL,
        fallbackModel: FALLBACK_MODEL,
        error: `Gemini returned HTTP ${res.status}`,
      };
    }
    return {
      ok: true,
      configured: true,
      primaryModel: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      primaryModel: PRIMARY_MODEL,
      fallbackModel: FALLBACK_MODEL,
      error: err instanceof Error ? err.message : "Unreachable",
    };
  }
}
