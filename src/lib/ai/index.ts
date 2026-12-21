import { runDemoMockAI } from "./demo-mock";
import { runGeminiFreeAI, probeGeminiFree } from "./gemini";
import { runLocalAI, probeLocalAI } from "./local";
import type {
  AIEngineId,
  AIProcessInput,
  AIProcessResult,
  AISettingsConfig,
} from "./types";

export { probeLocalAI, probeGeminiFree };
export type { AIEngineId, AIProcessInput, AIProcessResult, AISettingsConfig };

/**
 * Resolves the effective AI provider.
 * Honors `.env.local` AI_PROVIDER=gemini | local | mock (and groq/openrouter stubs)
 * before falling back to the persisted database AppSetting.aiMode.
 */
export function resolveAiModeFromEnv(dbAiMode?: string | null): AIEngineId {
  const envProvider = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  if (envProvider === "gemini" || envProvider === "gemini_free") return "GEMINI_FREE";
  if (envProvider === "local" || envProvider === "ollama") return "LOCAL";
  if (envProvider === "mock" || envProvider === "demo" || envProvider === "demo_mock") {
    return "DEMO_MOCK";
  }

  if (dbAiMode === "GEMINI_FREE") return "GEMINI_FREE";
  if (dbAiMode === "LOCAL") return "LOCAL";
  return "DEMO_MOCK";
}

export function getEnvProviderSummary() {
  const raw = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  return {
    envAiProvider: raw || null,
    geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
    groqKeyConfigured: Boolean(process.env.GROQ_API_KEY?.trim()),
    openRouterKeyConfigured: Boolean(process.env.OPENROUTER_API_KEY?.trim()),
    geminiModel: process.env.GEMINI_MODEL?.trim() || "gemini-3.8-flash",
    geminiFallbackModel: process.env.GEMINI_FALLBACK_MODEL?.trim() || "gemini-3.5-flash-lite",
  };
}

/**
 * Strictly isolated AI router:
 * - GEMINI_FREE: sends audio directly to gemini-3.8-flash (fallback gemini-3.5-flash-lite).
 * - LOCAL: runs Faster-Whisper + Ollama; NEVER silently falls back to mock data.
 * - DEMO_MOCK: runs simulated extraction clearly labeled DEMO_MOCK.
 */
export async function processCallWithAI(
  input: AIProcessInput,
  config: AISettingsConfig
): Promise<AIProcessResult> {
  const rawEnv = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  if (rawEnv === "groq" || rawEnv === "openrouter") {
    return {
      ok: false,
      engine: "LOCAL",
      error: `AI_PROVIDER=${rawEnv} is declared in .env.local, but only gemini (GEMINI_FREE), local (Faster-Whisper + Ollama), and mock (DEMO_MOCK) are wired for direct audio upload. Switch AI_PROVIDER=gemini to use free-tier multimodal audio extraction.`,
    };
  }

  const effectiveMode =
    config.aiMode === "GEMINI_FREE" || config.aiMode === "LOCAL" || config.aiMode === "DEMO_MOCK"
      ? config.aiMode
      : resolveAiModeFromEnv(config.aiMode);

  if (effectiveMode === "GEMINI_FREE") {
    return runGeminiFreeAI(input);
  }
  if (effectiveMode === "DEMO_MOCK") {
    return runDemoMockAI(input);
  }
  return runLocalAI(input, config);
}
