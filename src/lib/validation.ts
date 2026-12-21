import { z } from "zod";

export const RoleSchema = z.enum(["ADMIN", "MANAGER", "SALESPERSON"]);
export type UserRole = z.infer<typeof RoleSchema>;

export const DirectionSchema = z.enum(["INBOUND", "OUTBOUND", "MISSED"]);
export const IntentSchema = z.enum([
  "QUOTATION_REQUEST",
  "NEW_ORDER",
  "FOLLOW_UP",
  "PERSONAL",
  "MISSED_CALL",
  "UNKNOWN",
]);

export const PriceTypeSchema = z.enum([
  "CUSTOMER_REQUESTED",
  "NEGOTIATED",
  "CONFIRMED",
  "QUOTED_BY_US",
  "ASKED_BY_CUSTOMER",
]);

export const LeadStatusSchema = z.enum([
  "NEW",
  "ACTIVE",
  "FOLLOW_UP",
  "WON",
  "LOST",
]);

export const PipelineStageSchema = z.enum([
  "NEW_LEAD",
  "QUALIFIED",
  "QUOTE_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
]);

export const QuoteStatusSchema = z.enum([
  "DRAFT",
  "SENT",
  "APPROVED",
  "COMPLETED",
  "LOST",
]);

export const TranscriptSegmentSchema = z.object({
  speaker: z.enum(["REP", "CUSTOMER", "SYSTEM"]).or(z.string()),
  text: z.string(),
  startSec: z.number().min(0),
  endSec: z.number().min(0),
  highlights: z.array(z.string()).optional(),
});

export const ExtractedLineItemSchema = z.object({
  id: z.string().optional(),
  productName: z.string().min(1).max(200),
  sizeOrSpec: z.string().max(200).optional().default(""),
  quantity: z.number().positive().max(10_000_000),
  unit: z.string().max(40).optional().default("pcs"),
  unitPrice: z.number().min(0).max(100_000_000),
  priceType: PriceTypeSchema.optional().default("QUOTED_BY_US"),
  confidence: z.number().min(0).max(1).optional().default(0.8),
  needsVerification: z.boolean().optional().default(false),
  audioTimestampSec: z.number().int().min(0).nullable().optional(),
  historicalUnitPrice: z.number().min(0).nullable().optional(),
});

export const ApproveCallSchema = z.object({
  firmName: z.string().max(200).optional().default(""),
  contactName: z.string().max(200).optional().default(""),
  billingName: z.string().max(200).optional().default(""),
  gstin: z.string().max(25).optional(),
  deliveryAddress: z.string().max(500).optional().default(""),
  city: z.string().max(120).optional().default(""),
  intent: IntentSchema.optional(),
  isPersonal: z.boolean().optional().default(false),
  pipelineStage: PipelineStageSchema.optional(),
  followUpPromise: z.string().max(400).nullable().optional(),
  followUpDueAt: z.string().nullable().optional(),
  documentType: z.enum(["QUOTATION", "ORDER"]).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  notes: z.string().max(1000).optional(),
  lineItems: z.array(ExtractedLineItemSchema).default([]),
});

export const UpdateLeadSchema = z.object({
  contactName: z.string().max(200).optional(),
  firmName: z.string().max(200).optional(),
  billingName: z.string().max(200).optional(),
  gstin: z.string().max(25).optional(),
  deliveryAddress: z.string().max(500).optional(),
  city: z.string().max(120).optional(),
  status: LeadStatusSchema.optional(),
  pipelineStage: PipelineStageSchema.optional(),
  dealValue: z.number().min(0).optional(),
  notes: z.string().max(2000).optional(),
  ownerId: z.string().nullable().optional(),
  preferences: z.record(z.string(), z.unknown()).optional(),
});

export const UpdateQuoteSchema = z.object({
  status: QuoteStatusSchema.optional(),
  pipelineStage: z.enum(["DRAFT", "SENT", "NEGOTIATION", "WON", "LOST"]).optional(),
  notes: z.string().max(1000).optional(),
  taxRate: z.number().min(0).max(100).optional(),
  validUntil: z.string().nullable().optional(),
});

export const UpdateSettingsSchema = z.object({
  companyName: z.string().min(1).max(200).optional(),
  companyGstin: z.string().max(25).optional(),
  companyAddress: z.string().max(500).optional(),
  companyPhone: z.string().max(40).optional(),
  aiMode: z.enum(["GEMINI_FREE", "LOCAL", "DEMO_MOCK"]).optional(),
  ollamaUrl: z.string().url().optional(),
  ollamaModel: z.string().min(1).max(120).optional(),
  whisperMode: z.enum(["HTTP", "CLI"]).optional(),
  whisperEndpoint: z.string().max(300).optional(),
  whisperCliPath: z.string().max(300).optional(),
  minCallDurationSec: z.number().int().min(0).max(600).optional(),
  defaultTaxRate: z.number().min(0).max(50).optional(),
  requireConsent: z.boolean().optional(),
  encryptAudioAtRest: z.boolean().optional(),
  regenerateApiKey: z.boolean().optional(),
});

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1).max(200),
});

export const CreateInviteSchema = z.object({
  email: z.string().email(),
  role: RoleSchema,
  permissions: z.record(z.string(), z.boolean()).optional(),
});

export const AcceptInviteSchema = z.object({
  token: z.string().min(10),
  name: z.string().min(2).max(120),
  password: z.string().min(8).max(200),
  phone: z.string().max(25).optional(),
});

export const RegisterDeviceSchema = z.object({
  name: z.string().min(2).max(120),
  deviceIdentifier: z.string().min(3).max(160),
  assignedUserId: z.string().nullable().optional(),
  appVersion: z.string().max(40).optional(),
  simSlots: z
    .array(
      z.object({
        slot: z.number().int().min(1).max(4),
        label: z.string().max(60),
        carrier: z.string().max(60).optional(),
        phoneNumber: z.string().max(30).optional(),
      })
    )
    .optional(),
});

export const ALLOWED_AUDIO_EXTENSIONS = new Set([".m4a", ".mp3", ".wav", ".amr", ".ogg", ".webm"]);
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
