"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Search,
  Repeat,
  ChevronRight,
  X,
  Phone,
  MapPin,
  FileText,
  CheckCircle2,
  Circle,
  AlertCircle,
  ArrowUpRight,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { AudioPlayer } from "@/components/AudioPlayer";
import { StatusPill, getQuoteBadge } from "@/components/StatusPill";
import { useToast } from "@/components/Toast";
import {
  formatDateTime,
  formatINR,
  formatPhoneDisplay,
  formatRelativeTime,
  isOverdue,
  PIPELINE_LABELS,
  PIPELINE_STAGES,
} from "@/lib/format";
import type { IntelligenceDTO, LeadDTO } from "@/lib/ui-types";

interface LeadDetail {
  id: string;
  phone: string;
  firmName: string;
  contactName: string;
  billingName: string;
  gstin: string;
  deliveryAddress: string;
  city: string;
  status: string;
  pipelineStage: string;
  notes: string;
  calls: {
    id: string;
    direction: string;
    durationSec: number;
    status: string;
    intent: string;
    summary: string | null;
    audioUrl: string | null;
    callTimestamp: string;
  }[];
  quotes: {
    id: string;
    referenceCode: string;
    type: string;
    status: string;
    totalAmount: number;
    createdAt: string;
    items: {
      productName: string;
      sizeOrSpec: string;
      quantity: number;
      unit: string;
      unitPrice: number;
      priceType: string;
    }[];
  }[];
  tasks: {
    id: string;
    title: string;
    priority: string;
    dueAt: string | null;
    completed: boolean;
  }[];
}

export default function LeadsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [repeatOnly, setRepeatOnly] = useState(false);
  const [leads, setLeads] = useState<LeadDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<LeadDetail | null>(null);
  const [intel, setIntel] = useState<IntelligenceDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");

  const loadLeads = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("q", search.trim());
      if (repeatOnly) params.set("repeatOnly", "true");
      const res = await fetch(`/api/v1/leads?${params.toString()}`);
      if (res.status === 401) {
        router.push("/login");
        return;
      }
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setLeads(json.leads || []);
    } catch {
      toast("Failed to load leads", "error");
    } finally {
      setLoading(false);
    }
  }, [search, repeatOnly, toast, router]);

  useEffect(() => {
    const t = setTimeout(loadLeads, search ? 180 : 0);
    return () => clearTimeout(t);
  }, [loadLeads, search]);

  const openLead = async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    try {
      const res = await fetch(`/api/v1/leads/${id}`);
      const json = await res.json();
      if (json.lead) {
        setDetail(json.lead);
        setIntel(json.intelligence || null);
        setNotesDraft(json.lead.notes || "");
      }
    } catch {
      toast("Could not load lead timeline", "error");
    } finally {
      setDetailLoading(false);
    }
  };

  const updateLeadField = async (patch: Record<string, unknown>) => {
    if (!detail) return;
    try {
      const res = await fetch(`/api/v1/leads/${detail.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) throw new Error("Failed");
      toast("Lead updated");
      setDetail((prev) => (prev ? { ...prev, ...patch } as LeadDetail : prev));
      loadLeads();
    } catch {
      toast("Could not update lead", "error");
    }
  };

  const toggleTask = async (taskId: string, currentCompleted: boolean) => {
    try {
      const res = await fetch(`/api/v1/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ completed: !currentCompleted }),
      });
      if (!res.ok) throw new Error("Failed");
      setDetail((prev) =>
        prev
          ? {
              ...prev,
              tasks: prev.tasks.map((t) =>
                t.id === taskId ? { ...t, completed: !currentCompleted } : t
              ),
            }
          : prev
      );
      toast(!currentCompleted ? "Task completed" : "Task reopened");
      loadLeads();
    } catch {
      toast("Could not update task", "error");
    }
  };

  return (
    <AppShell>
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight leading-tight">
            Leads
          </h1>
          <p className="mt-1 text-[14px] text-[var(--cs-muted)]">
            Search customers, review call recordings, negotiated price memory, and follow-up tasks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRepeatOnly((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[12.5px] font-medium border transition-colors ${
              repeatOnly
                ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] border-[var(--cs-ink)]"
                : "border-[var(--cs-border)] hover:bg-[var(--cs-surface)]"
            }`}
          >
            <Repeat className="w-3.5 h-3.5" strokeWidth={1.75} />
            Repeat Buyers
          </button>
          <div className="relative w-56">
            <Search
              className="w-4 h-4 text-[var(--cs-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search firm or phone..."
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-surface)] pl-9 pr-3 py-2 text-[13px] outline-none focus:border-[var(--cs-ink)] focus:bg-[var(--cs-bg)]"
            />
          </div>
        </div>
      </header>

      <section className="rounded-xl border border-[var(--cs-border)] overflow-hidden bg-[var(--cs-bg)]">
        {loading ? (
          <div className="p-6 space-y-3 animate-pulse">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-14 rounded-lg bg-[var(--cs-surface)]" />
            ))}
          </div>
        ) : leads.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-[15px] font-semibold">No leads found</p>
            <p className="mt-1 text-[13px] text-[var(--cs-muted)]">
              Approve calls from the Live Feed to build your customer intelligence directory.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[var(--cs-border)]">
            {leads.map((lead) => (
              <li key={lead.id}>
                <button
                  type="button"
                  onClick={() => openLead(lead.id)}
                  className="w-full text-left px-5 py-4 flex items-center justify-between gap-4 hover:bg-[var(--cs-surface)]/70 transition-colors group"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14.5px] font-semibold truncate">
                        {lead.firmName || formatPhoneDisplay(lead.phone)}
                      </span>
                      {lead.isRepeatBuyer && (
                        <StatusPill label="REPEAT BUYER" tone="emerald" />
                      )}
                      {(lead.overdueTasks ?? 0) > 0 && (
                        <StatusPill
                          label={`${lead.overdueTasks} OVERDUE`}
                          tone="crimson"
                        />
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-3 flex-wrap text-[12.5px] text-[var(--cs-muted)] tabular-nums">
                      <span>{lead.contactName || "Unnamed contact"}</span>
                      <span>{formatPhoneDisplay(lead.phone)}</span>
                      {lead.city && <span>{lead.city}</span>}
                      <span>
                        {lead.counts?.calls ?? 0} calls · {lead.counts?.quotes ?? 0} quotes
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right tabular-nums hidden sm:block">
                      <div className="text-[13.5px] font-semibold">
                        {formatINR(lead.lifetimeRevenue || lead.dealValue || 0, 0)}
                      </div>
                      <div className="text-[11px] text-[var(--cs-muted)]">
                        {PIPELINE_LABELS[lead.pipelineStage] || lead.pipelineStage}
                      </div>
                    </div>
                    <ChevronRight
                      className="w-4 h-4 text-[var(--cs-muted)] opacity-50 group-hover:opacity-100"
                      strokeWidth={1.5}
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Lead Timeline Slide-Over */}
      {selectedId && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Lead timeline"
        >
          <div
            className="fixed inset-0 bg-black/35"
            onClick={() => setSelectedId(null)}
          />
          <div className="relative z-10 w-full max-w-[640px] h-full bg-[var(--cs-bg)] border-l border-[var(--cs-border)] flex flex-col">
            <div className="px-6 py-4 border-b border-[var(--cs-border)] flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-[19px] font-bold tracking-tight">
                    {detail?.firmName || "Loading..."}
                  </h2>
                  {intel?.isRepeatCustomer && (
                    <StatusPill label="REPEAT BUYER" tone="emerald" />
                  )}
                </div>
                {detail && (
                  <div className="mt-1 flex items-center gap-3 text-xs text-[var(--cs-muted)] tabular-nums flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <Phone className="w-3 h-3" strokeWidth={1.5} />
                      {formatPhoneDisplay(detail.phone)}
                    </span>
                    {detail.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" strokeWidth={1.5} />
                        {detail.city}
                      </span>
                    )}
                    {detail.gstin && <span>GST: {detail.gstin}</span>}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="p-2 rounded-lg text-[var(--cs-muted)] hover:bg-[var(--cs-surface)]"
                aria-label="Close lead timeline"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
              {detailLoading || !detail ? (
                <div className="space-y-4 animate-pulse">
                  <div className="h-24 rounded-xl bg-[var(--cs-surface)]" />
                  <div className="h-36 rounded-xl bg-[var(--cs-surface)]" />
                </div>
              ) : (
                <>
                  {/* Pipeline & Notes */}
                  <div className="rounded-xl bg-[var(--cs-surface)] border border-[var(--cs-border)] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                        Pipeline Stage
                      </span>
                      <select
                        value={detail.pipelineStage}
                        onChange={(e) =>
                          updateLeadField({ pipelineStage: e.target.value })
                        }
                        className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-1.5 text-xs font-medium"
                      >
                        {PIPELINE_STAGES.map((st) => (
                          <option key={st} value={st}>
                            {PIPELINE_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      value={notesDraft}
                      onChange={(e) => setNotesDraft(e.target.value)}
                      onBlur={() => {
                        if (notesDraft !== detail.notes) {
                          updateLeadField({ notes: notesDraft });
                        }
                      }}
                      rows={2}
                      placeholder="Customer preferences, payment terms, delivery instructions..."
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm outline-none focus:border-[var(--cs-ink)]"
                    />
                  </div>

                  {/* Upsell Opportunities */}
                  {intel && intel.upsellOpportunities.length > 0 && (
                    <div className="rounded-xl border border-[#05944f]/25 bg-[var(--cs-emerald-bg)]/50 p-4 space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#057a42] dark:text-[#34d389]">
                        Upsell Opportunities
                      </div>
                      {intel.upsellOpportunities.map((u, idx) => (
                        <div key={idx} className="text-xs flex items-start gap-1.5">
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#05944f] shrink-0 mt-0.5" />
                          <span>
                            <strong>{u.title}</strong> — {u.reason}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Follow-Up Tasks */}
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                      Follow-Up Tasks ({detail.tasks.length})
                    </h3>
                    {detail.tasks.length === 0 ? (
                      <p className="text-xs text-[var(--cs-muted)]">No follow-up tasks yet.</p>
                    ) : (
                      <div className="divide-y divide-[var(--cs-border)] rounded-xl border border-[var(--cs-border)]">
                        {detail.tasks.map((task) => {
                          const overdue = isOverdue(task.dueAt, task.completed);
                          return (
                            <button
                              key={task.id}
                              type="button"
                              onClick={() => toggleTask(task.id, task.completed)}
                              className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-[var(--cs-surface)]/50 transition-colors"
                            >
                              {task.completed ? (
                                <CheckCircle2 className="w-4 h-4 text-[#05944f] shrink-0 mt-0.5" />
                              ) : (
                                <Circle className="w-4 h-4 text-[var(--cs-muted)] shrink-0 mt-0.5" />
                              )}
                              <div className="flex-1 min-w-0">
                                <div
                                  className={`text-[13px] font-medium ${
                                    task.completed ? "line-through text-[var(--cs-muted)]" : ""
                                  }`}
                                >
                                  {task.title}
                                </div>
                                {task.dueAt && (
                                  <div
                                    className={`mt-0.5 text-[11px] flex items-center gap-1 tabular-nums ${
                                      overdue ? "text-[#e11900] font-semibold" : "text-[var(--cs-muted)]"
                                    }`}
                                  >
                                    {overdue && <AlertCircle className="w-3 h-3" />}
                                    {overdue ? "Overdue · " : "Due · "}
                                    {formatDateTime(task.dueAt)}
                                  </div>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Past Orders & Quotes (AI Context) */}
                  <section className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                        Past Quotes &amp; Orders ({detail.quotes.length})
                      </h3>
                      <span className="text-[10px] font-semibold uppercase tracking-wide pill-emerald rounded px-2 py-0.5">
                        Injected as AI Context
                      </span>
                    </div>
                    {detail.quotes.length === 0 ? (
                      <p className="text-xs text-[var(--cs-muted)]">No historical quotes or orders.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.quotes.map((qt) => {
                          const badge = getQuoteBadge(qt.status);
                          return (
                            <div
                              key={qt.id}
                              className="rounded-xl border border-[var(--cs-border)] p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-sm font-semibold tabular-nums">
                                  <FileText className="w-3.5 h-3.5 text-[var(--cs-muted)]" />
                                  {qt.referenceCode}
                                  <StatusPill label={badge.label} tone={badge.tone} />
                                </div>
                                <span className="text-sm font-bold tabular-nums">
                                  {formatINR(qt.totalAmount)}
                                </span>
                              </div>
                              <div className="text-xs text-[var(--cs-muted)] space-y-1">
                                {qt.items.map((item, i) => (
                                  <div key={i} className="flex justify-between tabular-nums">
                                    <span>
                                      {item.quantity} {item.unit} {item.productName}{" "}
                                      {item.sizeOrSpec && `(${item.sizeOrSpec})`}
                                    </span>
                                    <span>{formatINR(item.unitPrice)}/{item.unit}</span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>

                  {/* Past Calls & Recordings */}
                  <section className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                      Call History ({detail.calls.length})
                    </h3>
                    <div className="space-y-3">
                      {detail.calls.map((c) => (
                        <div
                          key={c.id}
                          className="rounded-xl border border-[var(--cs-border)] p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between text-xs text-[var(--cs-muted)] tabular-nums">
                            <span className="font-semibold text-[var(--cs-ink)]">
                              {c.direction} · {c.intent.replace(/_/g, " ")}
                            </span>
                            <span>{formatRelativeTime(c.callTimestamp)}</span>
                          </div>
                          {c.summary && (
                            <p className="text-[12.5px] text-[var(--cs-muted)] leading-relaxed">
                              {c.summary}
                            </p>
                          )}
                          {c.audioUrl && (
                            <AudioPlayer
                              src={c.audioUrl}
                              initialDurationSec={c.durationSec}
                              compact
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
