import { NextResponse } from "next/server";
import { probeGeminiFree, probeLocalAI } from "@/lib/ai";
import { getCurrentUser, unauthorizedResponse } from "@/lib/auth";
import { getOrCreateSettings } from "@/lib/settings";

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return unauthorizedResponse();

  const body = await request.json().catch(() => ({}));
  const settings = await getOrCreateSettings();

  const [localResult, geminiResult] = await Promise.all([
    probeLocalAI({
      aiMode: "LOCAL",
      ollamaUrl: String(body.ollamaUrl || settings.ollamaUrl),
      ollamaModel: String(body.ollamaModel || settings.ollamaModel),
      whisperMode: String(body.whisperMode || settings.whisperMode),
      whisperEndpoint: String(body.whisperEndpoint || settings.whisperEndpoint),
      whisperCliPath: String(body.whisperCliPath || settings.whisperCliPath),
    }),
    probeGeminiFree(),
  ]);

  return NextResponse.json({
    ok: true,
    checkedAt: new Date().toISOString(),
    ...localResult,
    gemini: geminiResult,
  });
}
