import { prisma } from "./db";
import { normalizePhone } from "./format";
import { safeJsonParse } from "./validation";

export interface HistoricalPriceHint {
  productName: string;
  sizeOrSpec: string;
  lastUnitPrice: number;
  lastQuantity: number;
  lastUnit: string;
  priceType: string;
  referenceCode: string;
  date: string;
}

export interface UpsellOpportunity {
  title: string;
  reason: string;
  suggestedProduct: string;
  estimatedValue?: number;
}

export interface CustomerIntelligence {
  isRepeatCustomer: boolean;
  leadId: string | null;
  firmName: string;
  totalCalls: number;
  totalOrders: number;
  totalRevenue: number;
  lastOrderRef: string | null;
  lastOrderDate: string | null;
  sameAsLastOrderDetected: boolean;
  sameAsLastOrderItems: HistoricalPriceHint[];
  historicalPriceHints: HistoricalPriceHint[];
  upsellOpportunities: UpsellOpportunity[];
  preferredLanguage: string | null;
}

const COMPLEMENTARY_RULES: { match: RegExp; suggest: string; reason: string; estPrice: number }[] = [
  {
    match: /corrugated|box|carton/i,
    suggest: "BOPP Packaging Tape (48mm × 65m)",
    reason: "Frequently ordered together with corrugated boxes for sealing.",
    estPrice: 38,
  },
  {
    match: /bopp|tape/i,
    suggest: "Stretch Wrap Film (500mm × 23μm)",
    reason: "Pallet wrapping upsell for regular packaging buyers.",
    estPrice: 310,
  },
  {
    match: /valve|brass/i,
    suggest: "PTFE Thread Seal Tape & CPVC Elbows",
    reason: "Standard plumbing fitting bundle for industrial valve orders.",
    estPrice: 28,
  },
  {
    match: /hdpe|drum/i,
    suggest: "Tamper-Evident Drum Bung Seals (Set of 100)",
    reason: "Protects bulk chemical/liquid consignments during transit.",
    estPrice: 450,
  },
  {
    match: /pouch|kraft/i,
    suggest: "Thermal Batch Printer Ribbons (110mm)",
    reason: "High-margin consumable for buyers purchasing printed pouches.",
    estPrice: 195,
  },
];

const REPEAT_ORDER_PATTERNS = [
  /same\s+(order|as\s+last|material|rate|quantity)/i,
  /pichli\s+baar/i,
  /wahi\s+(order|maal|rate|bhej)/i,
  /repeat\s+(order|kar)/i,
  /last\s+time/i,
  /purana\s+order/i,
  /same\s+wala/i,
];

export async function buildCustomerContext(rawPhone: string) {
  const canonical = normalizePhone(rawPhone);
  if (!canonical) return null;

  const lead = await prisma.lead.findUnique({
    where: { phone: canonical },
    include: {
      quotes: {
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { items: true },
      },
      calls: {
        orderBy: { callTimestamp: "desc" },
        take: 5,
        select: {
          id: true,
          intent: true,
          summary: true,
          language: true,
          callTimestamp: true,
        },
      },
      tasks: {
        where: { completed: false },
        orderBy: { dueAt: "asc" },
        take: 5,
      },
    },
  });

  if (!lead) return null;

  const priceHints: HistoricalPriceHint[] = [];
  const seenProducts = new Set<string>();
  let totalRevenue = 0;
  let lastOrderRef: string | null = null;
  let lastOrderDate: string | null = null;
  const lastOrderItems: HistoricalPriceHint[] = [];

  for (const q of lead.quotes) {
    if (["APPROVED", "COMPLETED"].includes(q.status)) {
      totalRevenue += q.totalAmount;
      if (!lastOrderRef) {
        lastOrderRef = q.referenceCode;
        lastOrderDate = q.createdAt.toISOString();
        for (const item of q.items) {
          lastOrderItems.push({
            productName: item.productName,
            sizeOrSpec: item.sizeOrSpec,
            lastUnitPrice: item.unitPrice,
            lastQuantity: item.quantity,
            lastUnit: item.unit,
            priceType: item.priceType,
            referenceCode: q.referenceCode,
            date: q.createdAt.toISOString(),
          });
        }
      }
    }

    for (const item of q.items) {
      const key = `${item.productName.toLowerCase()}::${item.sizeOrSpec.toLowerCase()}`;
      if (!seenProducts.has(key)) {
        seenProducts.add(key);
        priceHints.push({
          productName: item.productName,
          sizeOrSpec: item.sizeOrSpec,
          lastUnitPrice: item.unitPrice,
          lastQuantity: item.quantity,
          lastUnit: item.unit,
          priceType: item.priceType,
          referenceCode: q.referenceCode,
          date: q.createdAt.toISOString(),
        });
      }
    }
  }

  const prefs = safeJsonParse<Record<string, unknown>>(lead.preferencesJson, {});

  return {
    lead,
    totalCalls: lead.calls.length,
    totalOrders: lead.quotes.filter((q) => q.type === "ORDER" || ["APPROVED", "COMPLETED"].includes(q.status)).length,
    totalRevenue,
    lastOrderRef,
    lastOrderDate,
    lastOrderItems,
    priceHints,
    preferredLanguage: typeof prefs.language === "string" ? prefs.language : null,
  };
}

export async function analyzeCallIntelligence(params: {
  phoneNumber: string;
  transcriptText: string;
  currentProductNames: string[];
}): Promise<CustomerIntelligence> {
  const ctx = await buildCustomerContext(params.phoneNumber);
  const sameAsLastOrderDetected = REPEAT_ORDER_PATTERNS.some((re) =>
    re.test(params.transcriptText)
  );

  const combinedProducts = [
    ...params.currentProductNames,
    ...(ctx?.priceHints.map((h) => h.productName) ?? []),
  ];
  const existingLower = new Set(combinedProducts.map((p) => p.toLowerCase()));

  const upsellOpportunities: UpsellOpportunity[] = [];
  for (const rule of COMPLEMENTARY_RULES) {
    const triggered = combinedProducts.some((p) => rule.match.test(p));
    const alreadyBought = Array.from(existingLower).some((p) =>
      p.includes(rule.suggest.split(" ")[0].toLowerCase())
    );
    if (triggered && !alreadyBought) {
      upsellOpportunities.push({
        title: `Suggest ${rule.suggest}`,
        reason: rule.reason,
        suggestedProduct: rule.suggest,
        estimatedValue: rule.estPrice * 100,
      });
    }
  }

  return {
    isRepeatCustomer: Boolean(ctx && (ctx.totalOrders > 0 || ctx.totalCalls > 1)),
    leadId: ctx?.lead.id ?? null,
    firmName: ctx?.lead.firmName ?? "",
    totalCalls: ctx?.totalCalls ?? 0,
    totalOrders: ctx?.totalOrders ?? 0,
    totalRevenue: ctx?.totalRevenue ?? 0,
    lastOrderRef: ctx?.lastOrderRef ?? null,
    lastOrderDate: ctx?.lastOrderDate ?? null,
    sameAsLastOrderDetected: sameAsLastOrderDetected && (ctx?.lastOrderItems.length ?? 0) > 0,
    sameAsLastOrderItems: sameAsLastOrderDetected ? ctx?.lastOrderItems ?? [] : [],
    historicalPriceHints: ctx?.priceHints.slice(0, 8) ?? [],
    upsellOpportunities: upsellOpportunities.slice(0, 2),
    preferredLanguage: ctx?.preferredLanguage ?? null,
  };
}
