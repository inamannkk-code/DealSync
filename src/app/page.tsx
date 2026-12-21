"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  ChevronRight,
  AlertCircle,
  Search,
  BarChart3,
  Upload,
  Repeat,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CallDetailDrawer } from "@/components/CallDetailDrawer";
import { StatusPill, getCallBadge } from "@/components/StatusPill";
import { useToast } from "@/components/Toast";
import {
  formatDuration,
  formatINR,
  formatINRCompact,
  formatPhoneDisplay,
  formatRelativeTime,
} from "@/lib/format";
import type { CallDTO } from "@/lib/ui-types";

interface FeedKPIs {
  todaysCalls: number;
  pendingReview: number;
  failedCalls: number;
  draftedValue: number;
  overdueTasks: number;
}

const FILTERS = [
  { id: "all", label: "All" },
  { id: "needs_review", label: "Needs Review" },
  { id: "quotations", label: "Quotations" },
  { id: "orders", label: "Orders" },
  { id: "missed", label: "Missed Leads" },
  { id: "personal", label: "Personal" },
];

export default function LiveFeedPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [calls, setCalls] = useState<CallDTO[]>([]);
  const [kpis, setKpis] = useState<FeedKPIs>({
    todaysCalls: 0,
    pendingReview: 0,
    failedCalls: 0,
    draftedValue: 0,
    overdueTasks: 0,
  });
  const [aiMode, setAiMode] = useState<string>("DEMO_MOCK");
  const [companyName, setCompanyName] = useState("CallSync CRM");
  const [loading, setLoading] = useState(true);
  const [selectedCallId, setSelectedCallId] = useState<string | null>(null);

  const loadFeed = useCallback(async () => {
    try {
      const params = new URLSearchParams({ filter });
      if (search.trim()) params.set("q", search.trim());
      const res = await fetch(`/api/v1/calls?${params.toString()}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) throw new Error("Failed to load feed");
      const json = await res.json();
      setCalls(json.calls || []);
      if (json.kpis) setKpis(json.kpis);
      if (json.aiMode) setAiMode(json.aiMode);
      if (json.companyName) setCompanyName(json.companyName);
    } catch {
      toast("Unable to fetch live feed", "error");
    } finally {
      setLoading(false);
    }
  }, [filter, search, toast, router]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadFeed();
    }, search ? 180 : 0);
    return () => clearTimeout(timer);
  }, [loadFeed, search]);

  return (
    <AppShell aiMode={aiMode}>
      {/* Page Header */}
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight">
            Live Feed
          </h1>
          <p className="mt-1 text-[14px] text-[var(--cs-muted)]">
            Review AI-extracted calls, verify pricing, and push straight into your CRM.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/settings?tab=analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cs-border)] px-3.5 py-2 text-[13px] font-medium hover:bg-[var(--cs-surface)] transition-colors"
          >
            <BarChart3 className="w-4 h-4" strokeWidth={1.5} />
            Analytics
          </Link>
          <Link
            href="/settings?tab=upload"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-[13px] font-semibold hover:opacity-90 transition-opacity"
          >
            <Upload className="w-4 h-4" strokeWidth={1.75} />
            Upload Call
          </Link>
        </div>
      </header>

      {/* 3 Clean Top KPI Tiles */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <div className="rounded-xl bg-[var(--cs-surface)] border border-[var(--cs-border)] p-5">
          <div className="text-[12px] font-medium text-[var(--cs-muted)]">
            Today&apos;s Calls
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-bold tracking-tight tabular-nums">
              {kpis.todaysCalls}
            </span>
            {kpis.overdueTasks > 0 && (
              <Link
                href="/leads"
                className="inline-flex items-center gap-1 text-[11px] font-semibold pill-crimson rounded-full px-2 py-0.5"
              >
                <AlertCircle className="w-3 h-3" strokeWidth={1.75} />
                {kpis.overdueTasks} overdue
              </Link>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFilter("needs_review")}
          className="text-left rounded-xl bg-[var(--cs-surface)] border border-[var(--cs-border)] p-5 hover:border-[var(--cs-ink)]/30 transition-colors"
        >
          <div className="flex items-center justify-between text-[12px] font-medium text-[var(--cs-muted)]">
            <span>Pending Review</span>
            <span className="h-2 w-2 rounded-full bg-[#f59e0b]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-bold tracking-tight tabular-nums">
              {kpis.pendingReview}
            </span>
            <span className="text-[11px] font-medium text-[#b46906] dark:text-[#fbbf24]">
              Action needed
            </span>
          </div>
        </button>

        <Link
          href="/quotes"
          className="rounded-xl bg-[var(--cs-surface)] border border-[var(--cs-border)] p-5 hover:border-[var(--cs-ink)]/30 transition-colors"
        >
          <div className="text-[12px] font-medium text-[var(--cs-muted)]">
            Drafted Value (₹)
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <span className="text-[30px] font-bold tracking-tight tabular-nums">
              {formatINRCompact(kpis.draftedValue)}
            </span>
            <span className="text-[11px] font-medium text-[var(--cs-muted)]">
              View quotes
            </span>
          </div>
        </Link>
      </section>

      {/* Instant Filter Pills + Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 mb-5">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1"
          role="tablist"
          aria-label="Filter calls"
        >
          {FILTERS.map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(f.id)}
                className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]"
                    : "bg-[var(--cs-surface)] text-[var(--cs-muted)] hover:text-[var(--cs-ink)]"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search
            className="w-4 h-4 text-[var(--cs-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.5}
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search firm, phone, item..."
            className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface)] pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[var(--cs-ink)] focus:bg-[var(--cs-bg)] transition-colors"
          />
        </div>
      </div>

      {/* Uber-Clean Feed Rows */}
      <section className="rounded-xl border border-[var(--cs-border)] overflow-hidden bg-[var(--cs-bg)]">
        {loading ? (
          <div className="divide-y divide-[var(--cs-border)]">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="px-5 py-4 flex items-center gap-4 animate-pulse">
                <div className="h-9 w-9 rounded-full bg-[var(--cs-surface)]" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-48 rounded bg-[var(--cs-surface)]" />
                  <div className="h-3 w-72 rounded bg-[var(--cs-surface)]" />
                </div>
                <div className="h-6 w-24 rounded-full bg-[var(--cs-surface)]" />
              </div>
            ))}
          </div>
        ) : calls.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[15px] font-semibold">No calls match this filter</p>
            <p className="mt-1 text-[13px] text-[var(--cs-muted)]">
              Try clearing your filter or upload a test recording to see AI extraction in action.
            </p>
            <Link
              href="/settings?tab=upload"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-[13px] font-semibold hover:opacity-90"
            >
              <Upload className="w-4 h-4" strokeWidth={1.75} />
              Upload Test Call
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--cs-border)]">
            {calls.map((call) => {
              const badge = getCallBadge(call);
              const firstItem = call.lineItems?.[0];
              const isMissed = call.direction === "MISSED";
              const isOut = call.direction === "OUTBOUND";
              const primaryLabel =
                call.lead?.firmName ||
                (call.isPersonal ? "Personal Call" : formatPhoneDisplay(call.phoneNumber));

              return (
                <li key={call.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedCallId(call.id)}
                    className="w-full text-left px-4 sm:px-5 py-4 flex items-center gap-3 sm:gap-4 hover:bg-[var(--cs-surface)]/70 transition-colors group"
                  >
                    {/* Direction Icon */}
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isMissed
                          ? "pill-crimson"
                          : "bg-[var(--cs-surface)] text-[var(--cs-ink)]"
                      }`}
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-4 h-4" strokeWidth={1.6} />
                      ) : isOut ? (
                        <PhoneOutgoing className="w-4 h-4" strokeWidth={1.6} />
                      ) : (
                        <PhoneIncoming className="w-4 h-4" strokeWidth={1.6} />
                      )}
                    </div>

                    {/* Primary Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14.5px] font-semibold truncate">
                          {primaryLabel}
                        </span>
                        {call.intelligence?.isRepeatCustomer && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#05944f] uppercase tracking-wide"
                            title="Repeat Customer"
                          >
                            <Repeat className="w-3 h-3" strokeWidth={2} />
                            Repeat
                          </span>
                        )}
                        {call.quote?.referenceCode && (
                          <span className="text-[11px] font-medium text-[var(--cs-muted)] tabular-nums">
                            {call.quote.referenceCode}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-2 flex-wrap text-[12.5px] text-[var(--cs-muted)] tabular-nums">
                        <span>{formatPhoneDisplay(call.phoneNumber)}</span>
                        {call.durationSec > 0 && (
                          <span>· {formatDuration(call.durationSec)}</span>
                        )}
                        {firstItem ? (
                          <span className="inline-flex items-center rounded-md bg-[var(--cs-surface)] border border-[var(--cs-border)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--cs-ink)]">
                            {firstItem.quantity}× {firstItem.productName} •{" "}
                            {formatINR(firstItem.unitPrice)}
                            {call.lineItems.length > 1
                              ? ` +${call.lineItems.length - 1}`
                              : ""}
                          </span>
                        ) : call.summary ? (
                          <span className="truncate max-w-[340px]">
                            · {call.summary}
                          </span>
                        ) : null}
                      </div>
                    </div>

                    {/* Status + Timestamp */}
                    <div className="flex items-center gap-3 shrink-0">
                      <div className="flex flex-col items-end gap-1">
                        <StatusPill label={badge.label} tone={badge.tone} />
                        <span className="text-[11px] text-[var(--cs-muted)] tabular-nums">
                          {formatRelativeTime(call.callTimestamp)}
                        </span>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-[var(--cs-muted)] opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all hidden sm:block"
                        strokeWidth={1.5}
                      />
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Slide-Over Detail Drawer */}
      <CallDetailDrawer
        callId={selectedCallId}
        companyName={companyName}
        onClose={() => setSelectedCallId(null)}
        onUpdated={loadFeed}
      />
    </AppShell>
  );
}
