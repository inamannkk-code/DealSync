import { prisma } from "./db";
import { decryptText, encryptText, generateApiKey, sha256Hex } from "./crypto";

export async function getOrCreateSettings() {
  let settings = await prisma.appSetting.findUnique({ where: { id: "default" } });
  if (!settings) {
    const apiKey = generateApiKey("cs_live_");
    settings = await prisma.appSetting.create({
      data: {
        id: "default",
        aiMode: "DEMO_MOCK",
        ollamaUrl: process.env.OLLAMA_URL || "http://127.0.0.1:11434",
        ollamaModel: process.env.OLLAMA_MODEL || "qwen2.5:7b",
        whisperMode: "HTTP",
        whisperEndpoint: process.env.WHISPER_ENDPOINT || "http://127.0.0.1:8000/transcribe",
        whisperCliPath: process.env.WHISPER_CLI_PATH || "faster-whisper",
        minCallDurationSec: 15,
        defaultTaxRate: 18,
        requireConsent: true,
        encryptAudioAtRest: false,
        apiKeyPrefix: apiKey.slice(0, 14),
        apiKeyEncrypted: encryptText(apiKey),
        apiKeyHash: sha256Hex(apiKey),
      },
    });
  }
  return settings;
}

export async function getPlainApiKey(): Promise<string> {
  const settings = await getOrCreateSettings();
  if (!settings.apiKeyEncrypted) return "";
  return decryptText(settings.apiKeyEncrypted);
}
