"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer, Copy, Check } from "lucide-react";
import { formatDateTime, formatINR, formatWhatsAppQuote } from "@/lib/format";
import { useToast } from "./Toast";
import type { QuoteDTO } from "@/lib/ui-types";

interface CompanyInfo {
  name: string;
  gstin: string;
  address: string;
  phone: string;
}

export function PrintQuoteView({ id }: { id: string }) {
  const { toast } = useToast();
  const [quote, setQuote] = useState<QuoteDTO | null>(null);
  const [company, setCompany] = useState<CompanyInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    fetch(`/api/v1/quotes/${id}`)
      .then((r) => r.json())
      .then((json) => {
        if (json.quote) setQuote(json.quote);
        if (json.company) setCompany(json.company);
      })
      .catch(() => toast("Could not load quotation", "error"))
      .finally(() => setLoading(false));
  }, [id, toast]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white text-black text-sm">
        Loading printable document...
      </div>
    );
  }

  if (!quote) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-white text-black gap-3">
        <p className="text-sm font-medium">Quotation not found.</p>
        <Link href="/quotes" className="text-sm underline">
          Back to Quotes &amp; Orders
        </Link>
      </div>
    );
  }

  const handleCopy = async () => {
    const msg = formatWhatsAppQuote({
      referenceCode: quote.referenceCode,
      firmName: quote.lead.firmName || quote.lead.phone,
      contactName: quote.lead.contactName,
      type: quote.type,
      items: quote.items,
      taxRate: quote.taxRate,
      companyName: company?.name,
    });
    await navigator.clipboard.writeText(msg);
    setCopied(true);
    toast("Copied for WhatsApp");
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#f6f6f6] py-8 px-4 print:bg-white print:p-0 text-black">
      {/* Toolbar (hidden on print) */}
      <div className="no-print mx-auto max-w-[820px] mb-5 flex items-center justify-between gap-3">
        <Link
          href="/quotes"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5e5e5e] hover:text-black"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Quotes &amp; Orders
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ebebeb] bg-white px-3.5 py-2 text-sm font-medium hover:bg-[#f6f6f6]"
          >
            {copied ? (
              <Check className="w-4 h-4 text-[#05944f]" />
            ) : (
              <Copy className="w-4 h-4" />
            )}
            Copy WhatsApp
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-black text-white px-4 py-2 text-sm font-semibold hover:opacity-90"
          >
            <Printer className="w-4 h-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* A4 Clean Printable Sheet */}
      <article className="mx-auto max-w-[820px] bg-white border border-[#ebebeb] print:border-0 p-10 sm:p-12 space-y-8">
        <div className="flex items-start justify-between gap-6 border-b border-[#ebebeb] pb-6">
          <div>
            <div className="text-[22px] font-bold tracking-tight">
              {company?.name || "CallSync Industries"}
            </div>
            {company?.address && (
              <p className="mt-1 text-xs text-[#5e5e5e] max-w-sm">
                {company.address}
              </p>
            )}
            <div className="mt-1.5 text-xs text-[#5e5e5e] space-x-3 tabular-nums">
              {company?.gstin && <span>GSTIN: {company.gstin}</span>}
              {company?.phone && <span>Tel: {company.phone}</span>}
            </div>
          </div>

          <div className="text-right tabular-nums">
            <div className="text-[11px] font-bold uppercase tracking-widest text-[#5e5e5e]">
              {quote.type === "ORDER" ? "Order Confirmation" : "Tax Quotation"}
            </div>
            <div className="mt-1 text-[20px] font-bold">{quote.referenceCode}</div>
            <div className="mt-1 text-xs text-[#5e5e5e]">
              Date: {formatDateTime(quote.createdAt).split(",")[0]}
            </div>
            {quote.validUntil && (
              <div className="text-xs text-[#5e5e5e]">
                Valid until: {formatDateTime(quote.validUntil).split(",")[0]}
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 text-sm">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5e5e5e] mb-1">
              Bill To
            </div>
            <div className="font-semibold">
              {quote.lead.billingName || quote.lead.firmName}
            </div>
            {quote.lead.contactName && (
              <div className="text-xs text-[#5e5e5e]">
                Attn: {quote.lead.contactName}
              </div>
            )}
            {quote.lead.deliveryAddress && (
              <div className="text-xs text-[#5e5e5e] mt-1">
                {quote.lead.deliveryAddress}
              </div>
            )}
            {quote.lead.gstin && (
              <div className="text-xs text-[#5e5e5e] mt-1 tabular-nums">
                GSTIN: {quote.lead.gstin}
              </div>
            )}
          </div>
          <div className="text-right text-xs text-[#5e5e5e]">
            <div className="text-[11px] font-bold uppercase tracking-wider mb-1">
              Status
            </div>
            <div className="text-sm font-semibold text-black">{quote.status}</div>
            <div className="mt-1 tabular-nums">Phone: +91 {quote.lead.phone}</div>
          </div>
        </div>

        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-y border-black text-[11px] font-bold uppercase tracking-wider">
              <th className="py-2.5 pr-3">#</th>
              <th className="py-2.5 pr-3">Description</th>
              <th className="py-2.5 px-3 text-right">Qty</th>
              <th className="py-2.5 px-3 text-right">Rate (₹)</th>
              <th className="py-2.5 pl-3 text-right">Amount (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ebebeb] tabular-nums">
            {quote.items.map((item, idx) => (
              <tr key={idx}>
                <td className="py-3 pr-3 text-[#5e5e5e]">{idx + 1}</td>
                <td className="py-3 pr-3">
                  <div className="font-medium">{item.productName}</div>
                  {item.sizeOrSpec && (
                    <div className="text-xs text-[#5e5e5e]">{item.sizeOrSpec}</div>
                  )}
                </td>
                <td className="py-3 px-3 text-right">
                  {item.quantity} {item.unit}
                </td>
                <td className="py-3 px-3 text-right">
                  {formatINR(item.unitPrice)}
                </td>
                <td className="py-3 pl-3 text-right font-medium">
                  {formatINR(item.quantity * item.unitPrice)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <div className="w-full max-w-[280px] space-y-2 text-sm tabular-nums">
            <div className="flex justify-between text-[#5e5e5e]">
              <span>Subtotal</span>
              <span>{formatINR(quote.subtotalAmount)}</span>
            </div>
            <div className="flex justify-between text-[#5e5e5e]">
              <span>GST ({quote.taxRate}%)</span>
              <span>{formatINR(quote.taxAmount)}</span>
            </div>
            <div className="flex justify-between border-t border-black pt-2 text-base font-bold">
              <span>Grand Total</span>
              <span>{formatINR(quote.totalAmount)}</span>
            </div>
          </div>
        </div>

        {quote.notes && (
          <div className="border-t border-[#ebebeb] pt-4 text-xs text-[#5e5e5e]">
            <strong className="text-black">Notes / Terms:</strong> {quote.notes}
          </div>
        )}

        <div className="border-t border-[#ebebeb] pt-4 flex items-center justify-between text-[11px] text-[#5e5e5e]">
          <span>Generated by CallSync CRM</span>
          <span>Computer-generated quotation — no signature required</span>
        </div>
      </article>
    </div>
  );
}
