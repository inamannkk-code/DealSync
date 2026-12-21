"use client";

import React, { useCallback, useEffect, useState } from "react";
import { formatINR, formatINRCompact, PIPELINE_LABELS } from "@/lib/format";
import { useToast } from "./Toast";
import { StatusPill } from "./StatusPill";

interface AnalyticsData {
  summary: {
    totalBusinessCalls: number;
    personalCallsFiltered: number;
    missedCalls: number;
    wonOrders: number;
    revenue: number;
    avgOrderValue: number;
    conversionRate: number;
    pendingQuotations: number;
    pendingValue: number;
    lostOpportunities: number;
    lostValue: number;
    overdueTasks: number;
    repeatRate: number;
  };
  trend: { date: string; label: string; calls: number; revenue: number }[];
  employeePerformance: {
    userId: string;
    name: string;
    role: string;
    callsHandled: number;
    missedCalls: number;
    ordersWon: number;
    revenue: number;
    pendingQuotations: number;
  }[];
  customerHistory: {
    leadId: string;
    firmName: string;
    phone: string;
    pipelineStage: string;
    orderCount: number;
    quoteCount: number;
    lifetimeRevenue: number;
    isRepeatCustomer: boolean;
  }[];
}

const RANGES = [
  { id: "today", label: "Daily" },
  { id: "7d", label: "Weekly" },
  { id: "30d", label: "Monthly" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

export function AnalyticsPanel() {
  const { toast } = useToast();
  const [range, setRange] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ range });
      if (range === "custom" && from) params.set("from", from);
      if (range === "custom" && to) params.set("to", to);
      const res = await fetch(`/api/v1/analytics?${params.toString()}`);
      if (!res.ok) throw new Error("Failed");
      setData(await res.json());
    } catch {
      toast("Failed to load analytics", "error");
    } finally {
      setLoading(false);
    }
  }, [range, from, to, toast]);

  useEffect(() => {
    const t = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(t);
  }, [load]);

  const maxCalls = Math.max(1, ...(data?.trend.map((t) => t.calls) ?? [1]));

  return (
    <div className="space-y-6">
      {/* Date Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                range === r.id
                  ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]"
                  : "bg-[var(--cs-surface)] text-[var(--cs-muted)] hover:text-[var(--cs-ink)]"
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        {range === "custom" && (
          <div className="flex items-center gap-2 text-xs">
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5"
            />
            <span className="text-[var(--cs-muted)]">to</span>
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5"
            />
          </div>
        )}
      </div>

      {loading || !data ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-[var(--cs-surface)]" />
          ))}
        </div>
      ) : (
        <>
          {/* Clean Monochrome KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: "Sales Revenue",
                value: formatINRCompact(data.summary.revenue),
                sub: `${data.summary.wonOrders} confirmed orders`,
              },
              {
                label: "Conversion Rate",
                value: `${data.summary.conversionRate.toFixed(1)}%`,
                sub: `${data.summary.totalBusinessCalls} business calls`,
              },
              {
                label: "Avg Order Value",
                value: formatINRCompact(data.summary.avgOrderValue),
                sub: `Repeat rate ${data.summary.repeatRate.toFixed(0)}%`,
              },
              {
                label: "Pending / At Risk",
                value: formatINRCompact(data.summary.pendingValue),
                sub: `${data.summary.pendingQuotations} open quotes · ${data.summary.lostOpportunities} missed/lost`,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-4"
              >
                <div className="text-[11.5px] font-medium text-[var(--cs-muted)]">
                  {kpi.label}
                </div>
                <div className="mt-1.5 text-[24px] font-bold tracking-tight tabular-nums">
                  {kpi.value}
                </div>
                <div className="mt-1 text-[11px] text-[var(--cs-muted)] tabular-nums">
                  {kpi.sub}
                </div>
              </div>
            ))}
          </div>

          {/* Call & Revenue Trend */}
          <div className="rounded-xl border border-[var(--cs-border)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Call Volume Trend</h3>
              <span className="text-xs text-[var(--cs-muted)] tabular-nums">
                {data.summary.personalCallsFiltered} personal call(s) filtered out
              </span>
            </div>
            {data.trend.length === 0 ? (
              <p className="text-xs text-[var(--cs-muted)]">
                No call activity recorded for this date range.
              </p>
            ) : (
              <div className="flex items-end gap-2 h-36 pt-4">
                {data.trend.map((pt) => (
                  <div
                    key={pt.date}
                    className="flex-1 flex flex-col items-center gap-1.5 min-w-[32px]"
                  >
                    <span className="text-[10px] font-semibold tabular-nums text-[var(--cs-muted)]">
                      {pt.calls}
                    </span>
                    <div className="w-full flex items-end justify-center h-24">
                      <div
                        className="w-full max-w-[36px] rounded-t-md bg-[var(--cs-ink)] transition-all"
                        style={{
                          height: `${Math.max(10, Math.round((pt.calls / maxCalls) * 100))}%`,
                        }}
                        title={`${pt.label}: ${pt.calls} calls, ${formatINR(pt.revenue, 0)}`}
                      />
                    </div>
                    <span className="text-[10px] text-[var(--cs-muted)] whitespace-nowrap">
                      {pt.label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Employee Performance */}
          <div className="rounded-xl border border-[var(--cs-border)] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--cs-border)]">
              <h3 className="text-sm font-semibold">Employee Performance</h3>
            </div>
            <table className="w-full text-left text-[13px] min-w-[540px]">
              <thead>
                <tr className="bg-[var(--cs-surface)]/70 border-b border-[var(--cs-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                  <th className="py-2.5 px-4">Rep</th>
                  <th className="py-2.5 px-4 text-right">Calls</th>
                  <th className="py-2.5 px-4 text-right">Missed</th>
                  <th className="py-2.5 px-4 text-right">Orders Won</th>
                  <th className="py-2.5 px-4 text-right">Pending Quotes</th>
                  <th className="py-2.5 px-4 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cs-border)] tabular-nums">
                {data.employeePerformance.map((emp) => (
                  <tr key={emp.userId}>
                    <td className="py-3 px-4">
                      <div className="font-medium">{emp.name}</div>
                      <div className="text-[11px] text-[var(--cs-muted)] uppercase">
                        {emp.role}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right">{emp.callsHandled}</td>
                    <td className="py-3 px-4 text-right">{emp.missedCalls}</td>
                    <td className="py-3 px-4 text-right">{emp.ordersWon}</td>
                    <td className="py-3 px-4 text-right">{emp.pendingQuotations}</td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatINR(emp.revenue, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Customer Purchase History & Repeat Analysis */}
          <div className="rounded-xl border border-[var(--cs-border)] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--cs-border)]">
              <h3 className="text-sm font-semibold">
                Customer Purchase History &amp; Repeat Order Analysis
              </h3>
            </div>
            <table className="w-full text-left text-[13px] min-w-[540px]">
              <thead>
                <tr className="bg-[var(--cs-surface)]/70 border-b border-[var(--cs-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                  <th className="py-2.5 px-4">Customer</th>
                  <th className="py-2.5 px-4">Stage</th>
                  <th className="py-2.5 px-4 text-right">Orders / Quotes</th>
                  <th className="py-2.5 px-4 text-right">Lifetime Value</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cs-border)] tabular-nums">
                {data.customerHistory.map((cust) => (
                  <tr key={cust.leadId}>
                    <td className="py-3 px-4 flex items-center gap-2">
                      <span className="font-medium">{cust.firmName}</span>
                      {cust.isRepeatCustomer && (
                        <StatusPill label="REPEAT" tone="emerald" />
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--cs-muted)] text-xs">
                      {PIPELINE_LABELS[cust.pipelineStage] || cust.pipelineStage}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {cust.orderCount} / {cust.quoteCount}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">
                      {formatINR(cust.lifetimeRevenue, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
