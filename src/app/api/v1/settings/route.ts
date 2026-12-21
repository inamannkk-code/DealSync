import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { forbiddenResponse, getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import {
  encryptText,
  generateApiKey,
  isStrongEncryptionConfigured,
  sha256Hex,
} from "@/lib/crypto";
import { getEnvProviderSummary, resolveAiModeFromEnv } from "@/lib/ai";
import { getOrCreateSettings, getPlainApiKey } from "@/lib/settings";
import { UpdateSettingsSchema } from "@/lib/validation";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const settings = await getOrCreateSettings();
  const plainKey = user.permissions.canManageSettings ? await getPlainApiKey() : "";
  const envSummary = getEnvProviderSummary();

  return NextResponse.json({
    settings: {
      companyName: settings.companyName,
      companyGstin: settings.companyGstin,
      companyAddress: settings.companyAddress,
      companyPhone: settings.companyPhone,
      aiMode: settings.aiMode,
      effectiveAiMode: resolveAiModeFromEnv(settings.aiMode),
      envAi: envSummary,
      ollamaUrl: settings.ollamaUrl,
      ollamaModel: settings.ollamaModel,
      whisperMode: settings.whisperMode,
      whisperEndpoint: settings.whisperEndpoint,
      whisperCliPath: settings.whisperCliPath,
      minCallDurationSec: settings.minCallDurationSec,
      defaultTaxRate: settings.defaultTaxRate,
      requireConsent: settings.requireConsent,
      encryptAudioAtRest: settings.encryptAudioAtRest,
      apiKeyPrefix: settings.apiKeyPrefix,
      apiKey: plainKey,
      strongEncryptionConfigured: isStrongEncryptionConfigured(),
      dbProvider: process.env.DATABASE_URL?.startsWith("file:") ? "SQLite (Local)" : "PostgreSQL / Custom",
      updatedAt: settings.updatedAt,
    },
  });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();
  if (!user.permissions.canManageSettings) {
    return forbiddenResponse("You do not have permission to update settings.");
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = UpdateSettingsSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid settings payload", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  await getOrCreateSettings();
  const d = parsed.data;
  const updateData: Record<string, unknown> = {};

  if (d.companyName !== undefined) updateData.companyName = d.companyName;
  if (d.companyGstin !== undefined) updateData.companyGstin = d.companyGstin;
  if (d.companyAddress !== undefined) updateData.companyAddress = d.companyAddress;
  if (d.companyPhone !== undefined) updateData.companyPhone = d.companyPhone;
  if (d.aiMode !== undefined) updateData.aiMode = d.aiMode;
  if (d.ollamaUrl !== undefined) updateData.ollamaUrl = d.ollamaUrl;
  if (d.ollamaModel !== undefined) updateData.ollamaModel = d.ollamaModel;
  if (d.whisperMode !== undefined) updateData.whisperMode = d.whisperMode;
  if (d.whisperEndpoint !== undefined) updateData.whisperEndpoint = d.whisperEndpoint;
  if (d.whisperCliPath !== undefined) updateData.whisperCliPath = d.whisperCliPath;
  if (d.minCallDurationSec !== undefined) updateData.minCallDurationSec = d.minCallDurationSec;
  if (d.defaultTaxRate !== undefined) updateData.defaultTaxRate = d.defaultTaxRate;
  if (d.requireConsent !== undefined) updateData.requireConsent = d.requireConsent;
  if (d.encryptAudioAtRest !== undefined) updateData.encryptAudioAtRest = d.encryptAudioAtRest;

  let newPlainKey: string | undefined;
  if (d.regenerateApiKey) {
    newPlainKey = generateApiKey("cs_live_");
    updateData.apiKeyPrefix = newPlainKey.slice(0, 14);
    updateData.apiKeyEncrypted = encryptText(newPlainKey);
    updateData.apiKeyHash = sha256Hex(newPlainKey);
  }

  const updated = await prisma.appSetting.update({
    where: { id: "default" },
    data: updateData,
  });

  await logAudit({
    userId: user.id,
    actorLabel: user.email,
    action: "SETTINGS_UPDATE",
    entityType: "AppSetting",
    entityId: "default",
    metadata: {
      aiMode: updated.aiMode,
      minCallDurationSec: updated.minCallDurationSec,
      regeneratedKey: Boolean(d.regenerateApiKey),
    },
  });

  return NextResponse.json({
    ok: true,
    settings: {
      ...updated,
      apiKeyEncrypted: undefined,
      apiKeyHash: undefined,
      apiKey: newPlainKey ?? (await getPlainApiKey()),
      strongEncryptionConfigured: isStrongEncryptionConfigured(),
    },
  });
}
