import { z } from "zod";
import {
  ExtractedLineItemSchema,
  IntentSchema,
  TranscriptSegmentSchema,
} from "../validation";

const nullToEmpty = (v: unknown) => (v === null || v === undefined ? "" : v);

export const AIExtractionOutputSchema = z.object({
  firmName: z.preprocess(nullToEmpty, z.string()).default(""),
  contactName: z.preprocess(nullToEmpty, z.string()).default(""),
  billingName: z.preprocess(nullToEmpty, z.string()).default(""),
  deliveryAddress: z.preprocess(nullToEmpty, z.string()).default(""),
  city: z.preprocess(nullToEmpty, z.string()).default(""),
  intent: IntentSchema.default("UNKNOWN"),
  isPersonal: z.boolean().default(false),
  language: z.enum(["en", "hi", "hinglish", "unknown"]).default("unknown"),
  summary: z.preprocess(nullToEmpty, z.string()).default(""),
  followUpPromise: z.string().nullable().default(null),
  followUpDueAt: z.string().nullable().default(null),
  confidenceScore: z.number().min(0).max(1).default(0.5),
  fieldConfidence: z
    .object({
      firmName: z.number().min(0).max(1).optional(),
      billingName: z.number().min(0).max(1).optional(),
      deliveryAddress: z.number().min(0).max(1).optional(),
      intent: z.number().min(0).max(1).optional(),
      followUpPromise: z.number().min(0).max(1).optional(),
      overall: z.number().min(0).max(1).optional(),
    })
    .default({}),
  transcript: z.array(TranscriptSegmentSchema).default([]),
  lineItems: z.array(ExtractedLineItemSchema).default([]),
});

export type AIExtractionOutput = z.infer<typeof AIExtractionOutputSchema>;

export type AIEngineId = "GEMINI_FREE" | "LOCAL" | "DEMO_MOCK";

export interface AIProcessInput {
  callId: string;
  phoneNumber: string;
  direction: string;
  durationSec: number;
  audioBuffer?: Buffer | null;
  audioFilename?: string | null;
  customerContextText: string;
  existingFirmName?: string;
  existingContactName?: string;
  existingAddress?: string;
  lastOrderItems?: {
    productName: string;
    sizeOrSpec: string;
    quantity: number;
    unit: string;
    unitPrice: number;
  }[];
}

export interface AIProcessResult {
  ok: boolean;
  engine: AIEngineId;
  modelUsed?: string;
  data?: AIExtractionOutput;
  error?: string;
  rateLimited?: boolean;
}

export interface AISettingsConfig {
  aiMode: string; // GEMINI_FREE | LOCAL | DEMO_MOCK
  ollamaUrl: string;
  ollamaModel: string;
  whisperMode: string; // HTTP | CLI
  whisperEndpoint: string;
  whisperCliPath: string;
}
