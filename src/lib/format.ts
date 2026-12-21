export function normalizePhone(raw: string): string {
  const digits = (raw || "").replace(/\D/g, "");
  if (!digits) return "";
  // Canonicalize Indian 10-digit mobile numbers (+91 / 0 prefix)
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  if (digits.length > 10) {
    return digits.slice(-10);
  }
  return digits;
}

export function formatPhoneDisplay(raw: string): string {
  const digits = normalizePhone(raw);
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return raw || "Unknown";
}

export function formatINR(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function formatINRCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  if (safe >= 10000000) {
    return `₹${(safe / 10000000).toFixed(2)} Cr`;
  }
  if (safe >= 100000) {
    return `₹${(safe / 100000).toFixed(2)} L`;
  }
  return formatINR(safe, safe % 1 === 0 ? 0 : 2);
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatRelativeTime(input: string | Date): string {
  const date = typeof input === "string" ? new Date(input) : input;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay}d ago`;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
  });
}

export function formatDateTime(input: string | Date | null | undefined): string {
  if (!input) return "—";
  const date = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function isOverdue(dueAt: string | Date | null | undefined, completed = false): boolean {
  if (completed || !dueAt) return false;
  const date = typeof dueAt === "string" ? new Date(dueAt) : dueAt;
  return date.getTime() < Date.now();
}

export interface WhatsAppQuoteInput {
  referenceCode?: string;
  firmName: string;
  contactName?: string;
  type?: "QUOTATION" | "ORDER" | string;
  items: {
    productName: string;
    sizeOrSpec?: string;
    quantity: number;
    unit?: string;
    unitPrice: number;
  }[];
  taxRate?: number;
  followUpPromise?: string | null;
  companyName?: string;
}

export function formatWhatsAppQuote(input: WhatsAppQuoteInput): string {
  const title = input.type === "ORDER" ? "Order Confirmation" : "Quotation";
  const ref = input.referenceCode ? ` (${input.referenceCode})` : "";
  const lines: string[] = [
    `*${title}${ref}*`,
    `Dear ${input.contactName || input.firmName || "Sir/Ma'am"},`,
    input.firmName ? `Firm: ${input.firmName}` : "",
    "",
    "Please find the discussed item details below:",
  ].filter((l) => l !== "" || linesEmptyOk());

  function linesEmptyOk() {
    return true;
  }

  let subtotal = 0;
  input.items.forEach((item, idx) => {
    const lineTotal = (Number(item.quantity) || 0) * (Number(item.unitPrice) || 0);
    subtotal += lineTotal;
    const spec = item.sizeOrSpec ? ` (${item.sizeOrSpec})` : "";
    const unit = item.unit || "pcs";
    lines.push(
      `${idx + 1}. ${item.productName}${spec}\n   ${item.quantity} ${unit} × ${formatINR(item.unitPrice)} = ${formatINR(lineTotal)}`
    );
  });

  const taxRate = input.taxRate ?? 18;
  const tax = subtotal * (taxRate / 100);
  const grandTotal = subtotal + tax;

  lines.push("");
  lines.push(`Subtotal: ${formatINR(subtotal)}`);
  lines.push(`GST (${taxRate}%): ${formatINR(tax)}`);
  lines.push(`*Total Payable: ${formatINR(grandTotal)}*`);

  if (input.followUpPromise) {
    lines.push("");
    lines.push(`Next step: ${input.followUpPromise}`);
  }

  lines.push("");
  lines.push(`Regards,\n${input.companyName || "CallSync Sales Team"}`);
  return lines.join("\n");
}

export const INTENT_LABELS: Record<string, string> = {
  QUOTATION_REQUEST: "Quotation Request",
  NEW_ORDER: "New Order",
  FOLLOW_UP: "Follow-Up",
  PERSONAL: "Personal Call",
  MISSED_CALL: "Missed Call",
  UNKNOWN: "Needs Triage",
};

export const PRICE_TYPE_LABELS: Record<string, string> = {
  CUSTOMER_REQUESTED: "Customer Asked",
  NEGOTIATED: "Negotiated",
  CONFIRMED: "Confirmed",
  QUOTED_BY_US: "Quoted by Us",
  ASKED_BY_CUSTOMER: "Customer Asked",
};

export const PIPELINE_STAGES = [
  "NEW_LEAD",
  "QUALIFIED",
  "QUOTE_SENT",
  "NEGOTIATION",
  "WON",
  "LOST",
] as const;

export const PIPELINE_LABELS: Record<string, string> = {
  NEW_LEAD: "New Lead",
  QUALIFIED: "Qualified",
  QUOTE_SENT: "Quote Sent",
  NEGOTIATION: "Negotiation",
  WON: "Won",
  LOST: "Lost",
};
