export interface TranscriptSegment {
  speaker: string;
  text: string;
  startSec: number;
  endSec: number;
  highlights?: string[];
}

export interface LineItemDTO {
  id?: string;
  productName: string;
  sizeOrSpec: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  priceType: string;
  confidence?: number;
  needsVerification?: boolean;
  audioTimestampSec?: number | null;
  historicalUnitPrice?: number | null;
}

export interface IntelligenceDTO {
  isRepeatCustomer: boolean;
  leadId: string | null;
  firmName: string;
  totalCalls: number;
  totalOrders: number;
  totalRevenue: number;
  lastOrderRef?: string | null;
  lastOrderDate?: string | null;
  sameAsLastOrderDetected: boolean;
  sameAsLastOrderItems: {
    productName: string;
    sizeOrSpec: string;
    lastUnitPrice: number;
    lastQuantity: number;
    lastUnit: string;
    priceType: string;
    referenceCode: string;
    date: string;
  }[];
  historicalPriceHints: {
    productName: string;
    sizeOrSpec: string;
    lastUnitPrice: number;
    lastQuantity: number;
    lastUnit: string;
    priceType: string;
    referenceCode: string;
    date: string;
  }[];
  upsellOpportunities: {
    title: string;
    reason: string;
    suggestedProduct: string;
    estimatedValue?: number;
  }[];
}

export interface CallDTO {
  id: string;
  leadId: string | null;
  phoneNumber: string;
  direction: string;
  durationSec: number;
  simSlot: number;
  audioUrl: string | null;
  recordingConsent: boolean;
  isPersonal: boolean;
  status: string;
  syncStatus: string;
  intent: string;
  language: string;
  summary: string | null;
  transcript: TranscriptSegment[];
  fieldConfidence: Record<string, number>;
  confidenceScore: number | null;
  followUpPromise: string | null;
  followUpDueAt: string | null;
  aiEngineUsed: string;
  aiError: string | null;
  intelligence: IntelligenceDTO | null;
  callTimestamp: string;
  lead: {
    id: string;
    firmName: string;
    contactName: string;
    billingName: string;
    deliveryAddress?: string;
    city?: string;
    gstin?: string;
    pipelineStage: string;
    status: string;
  } | null;
  assignedUser?: { id: string; name: string; role: string } | null;
  device?: { id: string; name: string } | null;
  lineItems: LineItemDTO[];
  quote: {
    id: string;
    referenceCode: string;
    type: string;
    status: string;
    totalAmount: number;
  } | null;
}

export interface LeadDTO {
  id: string;
  phone: string;
  contactName: string;
  firmName: string;
  billingName: string;
  gstin?: string;
  deliveryAddress: string;
  city: string;
  status: string;
  pipelineStage: string;
  dealValue: number;
  notes: string;
  owner?: { id: string; name: string; role: string } | null;
  counts?: { calls: number; quotes: number; tasks: number };
  wonOrderCount?: number;
  lifetimeRevenue?: number;
  isRepeatBuyer?: boolean;
  overdueTasks?: number;
  lastQuoteAt?: string | null;
  updatedAt: string;
}

export interface QuoteDTO {
  id: string;
  referenceCode: string;
  type: "QUOTATION" | "ORDER" | string;
  status: string;
  pipelineStage: string;
  subtotalAmount: number;
  taxRate: number;
  taxAmount: number;
  totalAmount: number;
  validUntil: string | null;
  notes: string;
  createdAt: string;
  lead: {
    id: string;
    firmName: string;
    contactName: string;
    billingName: string;
    phone: string;
    deliveryAddress: string;
    city: string;
    gstin?: string;
  };
  owner?: { id: string; name: string } | null;
  items: LineItemDTO[];
}
