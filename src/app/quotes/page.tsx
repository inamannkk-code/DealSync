"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Copy,
  Check,
  Printer,
  Search,
  Send,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { StatusPill, getQuoteBadge } from "@/components/StatusPill";
import { useToast } from "@/components/Toast";
import {
  formatDateTime,
  formatINR,
  formatWhatsAppQuote,
} from "@/lib/format";
import type { QuoteDTO } from "@/lib/ui-types";

const TABS = [
  { id: "DRAFT", label: "Drafts" },
  { id: "SENT", label: "Sent" },
  { id: "APPROVED", label: "Approved" },
  { id: "ALL", label: "All" },
];

export default function QuotesPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [tab, setTab] = useState("ALL");
  const [search, setSearch] = useState("");
  const [quotes, setQuotes] = useState<QuoteDTO[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({
    DRAFT: 0,
    SENT: 0,
    APPROVED: 0,
    ALL: 0,
  });
  const [companyName, setCompanyName] = useState("CallSync CRM");
  const [loading, setLoading] = useState(true);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadQuotes = useCallback(async () => {
    try {
      const params = new URLSearchParams({ status: tab });
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/v1/quotes?${params.toString()}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setQuotes(json.quotes || []);
      if (json.counts) setCounts(json.counts);
      if (json.companyName) setCompanyName(json.companyName);
    } catch {
      toast("Failed to load quotes & orders", "error");
    } finally {
      setLoading(false);
    }
  }, [tab, search, toast, router]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadQuotes();
    }, 0);
    return () => clearTimeout(t);
  }, [loadQuotes]);

  const updateStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/v1/quotes/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Update failed");
      toast(`Marked as ${status}`);
      loadQuotes();
    } catch {
      toast("Could not update status", "error");
    }
  };

  const handleCopyWhatsApp = async (q: QuoteDTO) => {
    const text = formatWhatsAppQuote({
      referenceCode: q.referenceCode,
      firmName: q.lead.firmName || q.lead.phone,
      contactName: q.lead.contactName,
      type: q.type,
      items: q.items,
      taxRate: q.taxRate,
      companyName,
    });
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(q.id);
      toast(`Copied ${q.referenceCode} for WhatsApp`);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      toast("Copy failed", "error");
    }
  };

  return (
    <AppShell>
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight">
            Quotes &amp; Orders
          </h1>
          <p className="mt-1 text-[14px] text-[var(--cs-muted)]">
            Manage drafted GST quotations, confirm customer orders, copy for WhatsApp, or export PDF.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-[var(--cs-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ref, firm, phone..."
            className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface)] pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[var(--cs-ink)] focus:bg-[var(--cs-bg)]"
          />
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center gap-1.5 mb-5 overflow-x-auto pb-1">
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                active
                  ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]"
                  : "bg-[var(--cs-surface)] text-[var(--cs-muted)] hover:text-[var(--cs-ink)]"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`text-[11px] tabular-nums ${
                  active ? "opacity-75" : "opacity-60"
                }`}
              >
                {counts[t.id] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Table */}
      <section className="rounded-xl border border-[var(--cs-border)] overflow-x-auto bg-[var(--cs-bg)]">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-[var(--cs-surface)]" />
            ))}
          </div>
        ) : quotes.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[15px] font-semibold">No records in this tab</p>
            <p className="mt-1 text-[13px] text-[var(--cs-muted)]">
              Approve a call from the{" "}
              <Link href="/" className="text-[var(--cs-ink)] underline">
                Live Feed
              </Link>{" "}
              to generate a draft quotation or order automatically.
            </p>
          </div>
        ) : (
          <table className="w-full text-left border-collapse min-w-[780px]">
            <thead>
              <tr className="border-b border-[var(--cs-border)] bg-[var(--cs-surface)]/70 text-[11px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Total (incl. GST)</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--cs-border)] text-[13px]">
              {quotes.map((q) => {
                const badge = getQuoteBadge(q.status);
                const first = q.items[0];
                return (
                  <tr
                    key={q.id}
                    className="hover:bg-[var(--cs-surface)]/50 transition-colors"
                  >
                    <td className="py-3.5 px-4 tabular-nums">
                      <div className="font-semibold">{q.referenceCode}</div>
                      <div className="text-[11px] text-[var(--cs-muted)]">
                        {q.type} · {formatDateTime(q.createdAt).split(",")[0]}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium">
                        {q.lead.firmName || q.lead.phone}
                      </div>
                      <div className="text-[11.5px] text-[var(--cs-muted)]">
                        {q.lead.contactName || q.lead.city || q.lead.phone}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-[12.5px] text-[var(--cs-muted)]">
                      {first ? (
                        <span>
                          {first.quantity}× {first.productName}
                          {q.items.length > 1 ? ` +${q.items.length - 1} more` : ""}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <StatusPill label={badge.label} tone={badge.tone} />
                    </td>
                    <td className="py-3.5 px-4 text-right font-semibold tabular-nums">
                      {formatINR(q.totalAmount)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        {q.status === "DRAFT" && (
                          <button
                            type="button"
                            onClick={() => updateStatus(q.id, "SENT")}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--cs-border)] px-2.5 py-1.5 text-[11.5px] font-medium hover:bg-[var(--cs-surface)]"
                            title="Mark Sent"
                          >
                            <Send className="w-3 h-3" strokeWidth={1.6} />
                            Send
                          </button>
                        )}
                        {(q.status === "DRAFT" || q.status === "SENT") && (
                          <button
                            type="button"
                            onClick={() => updateStatus(q.id, "APPROVED")}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-2.5 py-1.5 text-[11.5px] font-semibold hover:opacity-90"
                            title="Approve as Order"
                          >
                            <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
                            Approve
                          </button>
                        )}
                        {q.status === "SENT" && (
                          <button
                            type="button"
                            onClick={() => updateStatus(q.id, "LOST")}
                            className="p-1.5 rounded-md text-[var(--cs-muted)] hover:text-[#e11900] hover:bg-[var(--cs-surface)]"
                            title="Mark Lost"
                          >
                            <XCircle className="w-3.5 h-3.5" strokeWidth={1.6} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleCopyWhatsApp(q)}
                          className="p-1.5 rounded-md border border-[var(--cs-border)] hover:bg-[var(--cs-surface)]"
                          title="Copy for WhatsApp"
                          aria-label="Copy for WhatsApp"
                        >
                          {copiedId === q.id ? (
                            <Check className="w-3.5 h-3.5 text-[#05944f]" strokeWidth={2} />
                          ) : (
                            <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
                          )}
                        </button>
                        <Link
                          href={`/quotes/${q.id}/print`}
                          className="p-1.5 rounded-md border border-[var(--cs-border)] hover:bg-[var(--cs-surface)]"
                          title="Print / Export PDF Quote"
                          aria-label="Print or export PDF"
                        >
                          <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </AppShell>
  );
}
