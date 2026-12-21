import { type AIProcessInput, type AIProcessResult } from "./types";

/**
 * STRICTLY ISOLATED DEMO MOCK PROCESSOR.
 * Runs ONLY when AppSetting.aiMode === "DEMO_MOCK".
 * Every record processed here is tagged aiEngineUsed="DEMO_MOCK" so users always
 * distinguish simulated demo extractions from real Local AI output.
 */
export async function runDemoMockAI(input: AIProcessInput): Promise<AIProcessResult> {
  // Brief realistic processing delay so UI loading states are observable
  await new Promise((r) => setTimeout(r, 350));

  const nameHint = (input.audioFilename || "").toLowerCase();
  const dur = Math.max(20, input.durationSec || 95);
  const dueTomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

  // If this is a missed call, classify cleanly without fabricating line items
  if (input.direction === "MISSED" || dur <= 2) {
    return {
      ok: true,
      engine: "DEMO_MOCK",
      data: {
        firmName: input.existingFirmName || "",
        contactName: input.existingContactName || "",
        billingName: input.existingFirmName || "",
        deliveryAddress: input.existingAddress || "",
        city: "",
        intent: "MISSED_CALL",
        isPersonal: false,
        language: "unknown",
        summary: "[Demo Mock] Missed inbound call — no audio recorded. Schedule callback.",
        followUpPromise: "Return missed call and qualify requirement",
        followUpDueAt: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
        confidenceScore: 1,
        fieldConfidence: { intent: 1, overall: 1 },
        transcript: [],
        lineItems: [],
      },
    };
  }

  // Personal call keyword detection in filename for easy manual testing
  if (nameHint.includes("personal") || nameHint.includes("home")) {
    return {
      ok: true,
      engine: "DEMO_MOCK",
      data: {
        firmName: "",
        contactName: "",
        billingName: "",
        deliveryAddress: "",
        city: "",
        intent: "PERSONAL",
        isPersonal: true,
        language: "hinglish",
        summary: "[Demo Mock] Detected personal non-business conversation.",
        followUpPromise: null,
        followUpDueAt: null,
        confidenceScore: 0.93,
        fieldConfidence: { intent: 0.93, overall: 0.93 },
        transcript: [
          {
            speaker: "CUSTOMER",
            text: "Hello, ghar kab tak aaoge aaj? Sabzi lete aana please.",
            startSec: 1,
            endSec: 7,
          },
          {
            speaker: "REP",
            text: "Haan, 8 baje tak nikal jaunga office se.",
            startSec: 8,
            endSec: 13,
          },
        ],
        lineItems: [],
      },
    };
  }

  // Repeat-customer "same order as last time" demo if historical orders exist
  if (input.lastOrderItems && input.lastOrderItems.length > 0) {
    const first = input.lastOrderItems[0];
    return {
      ok: true,
      engine: "DEMO_MOCK",
      data: {
        firmName: input.existingFirmName || "",
        contactName: input.existingContactName || "",
        billingName: input.existingFirmName || "",
        deliveryAddress: input.existingAddress || "",
        city: "",
        intent: "NEW_ORDER",
        isPersonal: false,
        language: "hinglish",
        summary: `[Demo Mock] Repeat buyer requested "same order as last time" (${first.quantity} ${first.unit} ${first.productName}). Verify current rate before dispatch.`,
        followUpPromise: "Confirm stock and send updated order confirmation on WhatsApp",
        followUpDueAt: dueTomorrow,
        confidenceScore: 0.87,
        fieldConfidence: {
          firmName: 0.96,
          billingName: 0.92,
          deliveryAddress: 0.9,
          intent: 0.91,
          followUpPromise: 0.85,
          overall: 0.87,
        },
        transcript: [
          {
            speaker: "CUSTOMER",
            text: `Namaste ji, ${input.existingFirmName || "hamara"} same order as last time chahiye — pichli baar wala ${first.productName}.`,
            startSec: 2,
            endSec: 11,
            highlights: ["same order as last time", first.productName],
          },
          {
            speaker: "REP",
            text: `Bilkul sir, last rate ₹${first.unitPrice} tha. Is baar confirmation check karke WhatsApp kar deta hoon.`,
            startSec: 12,
            endSec: Math.min(dur - 2, 24),
            highlights: [`₹${first.unitPrice}`, "WhatsApp"],
          },
        ],
        lineItems: input.lastOrderItems.map((item, idx) => ({
          productName: item.productName,
          sizeOrSpec: item.sizeOrSpec,
          quantity: item.quantity,
          unit: item.unit,
          unitPrice: item.unitPrice,
          priceType: idx === 0 ? "NEGOTIATED" : "QUOTED_BY_US",
          confidence: idx === 0 ? 0.72 : 0.86,
          needsVerification: idx === 0,
          audioTimestampSec: Math.min(dur - 2, 12 + idx * 8),
          historicalUnitPrice: item.unitPrice,
        })),
      },
    };
  }

  // Generic realistic Indian B2B demo extraction (explicitly marked [Demo Mock])
  const priceTimestamp = Math.min(Math.max(8, Math.floor(dur * 0.55)), Math.max(8, dur - 3));
  return {
    ok: true,
    engine: "DEMO_MOCK",
    data: {
      firmName: input.existingFirmName || "",
      contactName: input.existingContactName || "",
      billingName: input.existingFirmName || "",
      deliveryAddress: input.existingAddress || "",
      city: "",
      intent: "QUOTATION_REQUEST",
      isPersonal: false,
      language: "hinglish",
      summary:
        "[Demo Mock] Simulated Hinglish quotation inquiry detected for packaging boxes & tape. Enter/confirm firm name and uncertain rate before pushing to CRM.",
      followUpPromise: "Send GST quotation PDF on WhatsApp by evening",
      followUpDueAt: dueTomorrow,
      confidenceScore: 0.79,
      fieldConfidence: {
        firmName: input.existingFirmName ? 0.92 : 0.42,
        billingName: input.existingFirmName ? 0.88 : 0.4,
        deliveryAddress: input.existingAddress ? 0.86 : 0.35,
        intent: 0.94,
        followUpPromise: 0.82,
        overall: 0.79,
      },
      transcript: [
        {
          speaker: "CUSTOMER",
          text: "Hello ji, humein 400 pieces 5-Ply Corrugated Box chahiye 18×12×10 size mein. Urgent requirement hai.",
          startSec: 2,
          endSec: Math.min(dur, 12),
          highlights: ["400 pieces", "5-Ply Corrugated Box", "18×12×10"],
        },
        {
          speaker: "REP",
          text: "Sir 5-ply ka standard rate ₹44 per piece chal raha hai, quantity 400 hai toh ₹42.50 tak check kar leta hoon.",
          startSec: priceTimestamp,
          endSec: Math.min(dur, priceTimestamp + 10),
          highlights: ["₹44", "₹42.50"],
        },
        {
          speaker: "CUSTOMER",
          text: "Theek hai, 150 roll BOPP Tape bhi daal dena saath mein. Evening tak GST quote WhatsApp bhej do.",
          startSec: Math.min(dur, priceTimestamp + 11),
          endSec: Math.min(dur, priceTimestamp + 20),
          highlights: ["150 roll", "BOPP Tape", "GST quote", "WhatsApp"],
        },
      ],
      lineItems: [
        {
          productName: "Corrugated Box",
          sizeOrSpec: '5-Ply Kraft, 18×12×10"',
          quantity: 400,
          unit: "pcs",
          unitPrice: 42.5,
          priceType: "NEGOTIATED",
          confidence: 0.64,
          needsVerification: true,
          audioTimestampSec: priceTimestamp,
          historicalUnitPrice: null,
        },
        {
          productName: "BOPP Packaging Tape",
          sizeOrSpec: "48mm × 65m, Transparent",
          quantity: 150,
          unit: "rolls",
          unitPrice: 38,
          priceType: "QUOTED_BY_US",
          confidence: 0.89,
          needsVerification: false,
          audioTimestampSec: Math.min(dur, priceTimestamp + 12),
          historicalUnitPrice: null,
        },
      ],
    },
  };
}
