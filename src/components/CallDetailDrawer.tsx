"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  X,
  Play,
  Plus,
  Trash2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Repeat,
  ArrowUpRight,
} from "lucide-react";
import { AudioPlayer, type AudioPlayerHandle } from "./AudioPlayer";
import { ConfidenceBadge, StatusPill, getCallBadge } from "./StatusPill";
import { useToast } from "./Toast";
import {
  formatDuration,
  formatINR,
  formatPhoneDisplay,
  formatWhatsAppQuote,
  INTENT_LABELS,
  PIPELINE_LABELS,
  PIPELINE_STAGES,
} from "@/lib/format";
import type { CallDTO, LineItemDTO } from "@/lib/ui-types";

interface CallDetailDrawerProps {
  callId: string | null;
  companyName: string;
  onClose: () => void;
  onUpdated: () => void;
}

function renderHighlightedText(text: string, highlights?: string[]) {
  if (!highlights || highlights.length === 0) return text;
  const escaped = highlights
    .filter(Boolean)
    .map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (escaped.length === 0) return text;
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re);
  return parts.map((part, idx) =>
    escaped.some((h) => part.toLowerCase() === h.replace(/\\/g, "").toLowerCase()) ? (
      <mark
        key={idx}
        className="bg-[#fef5e7] dark:bg-[#2a1d06] text-[#925400] dark:text-[#fbbf24] rounded px-1 font-medium"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

export function CallDetailDrawer({
  callId,
  companyName,
  onClose,
  onUpdated,
}: CallDetailDrawerProps) {
  const { toast } = useToast();
  const playerRef = useRef<AudioPlayerHandle | null>(null);

  const [loading, setLoading] = useState(false);
  const [call, setCall] = useState<CallDTO | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [ignoring, setIgnoring] = useState(false);
  const [copied, setCopied] = useState(false);

  // Editable CRM fields
  const [firmName, setFirmName] = useState("");
  const [contactName, setContactName] = useState("");
  const [billingName, setBillingName] = useState("");
  const [gstin, setGstin] = useState("");
  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [city, setCity] = useState("");
  const [intent, setIntent] = useState("QUOTATION_REQUEST");
  const [pipelineStage, setPipelineStage] = useState("QUALIFIED");
  const [isPersonal, setIsPersonal] = useState(false);
  const [followUpPromise, setFollowUpPromise] = useState("");
  const [followUpDueAt, setFollowUpDueAt] = useState("");
  const [taxRate, setTaxRate] = useState(18);
  const [lineItems, setLineItems] = useState<LineItemDTO[]>([]);

  const hydrate = (data: CallDTO) => {
    setCall(data);
    setFirmName(data.lead?.firmName || "");
    setContactName(data.lead?.contactName || "");
    setBillingName(data.lead?.billingName || data.lead?.firmName || "");
    setGstin(data.lead?.gstin || "");
    setDeliveryAddress(data.lead?.deliveryAddress || "");
    setCity(data.lead?.city || "");
    setIntent(data.intent === "UNKNOWN" ? "QUOTATION_REQUEST" : data.intent);
    setPipelineStage(data.lead?.pipelineStage || "QUALIFIED");
    setIsPersonal(Boolean(data.isPersonal));
    setFollowUpPromise(data.followUpPromise || "");
    setFollowUpDueAt(
      data.followUpDueAt
        ? new Date(data.followUpDueAt).toISOString().slice(0, 16)
        : ""
    );
    setLineItems(
      (data.lineItems || []).map((li) => ({
        ...li,
        quantity: Number(li.quantity) || 1,
        unitPrice: Number(li.unitPrice) || 0,
        unit: li.unit || "pcs",
        priceType: li.priceType || "QUOTED_BY_US",
      }))
    );
  };

  useEffect(() => {
    let cancelled = false;
    if (!callId) {
      queueMicrotask(() => {
        if (!cancelled) setCall(null);
      });
      return () => {
        cancelled = true;
      };
    }
    queueMicrotask(() => {
      if (!cancelled) setLoading(true);
    });
    fetch(`/api/v1/calls/${callId}`)
      .then((res) => res.json())
      .then((json) => {
        if (!cancelled && json.call) {
          hydrate(json.call);
        }
      })
      .catch(() => {
        if (!cancelled) toast("Failed to load call details", "error");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [callId, toast]);

  useEffect(() => {
    if (!callId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [callId, onClose]);

  const subtotal = useMemo(
    () =>
      lineItems.reduce(
        (sum, li) => sum + (Number(li.quantity) || 0) * (Number(li.unitPrice) || 0),
        0
      ),
    [lineItems]
  );
  const taxAmount = (subtotal * taxRate) / 100;
  const grandTotal = subtotal + taxAmount;

  if (!callId) return null;

  const badge = call ? getCallBadge(call) : null;

  const updateLineItem = (idx: number, patch: Partial<LineItemDTO>) => {
    setLineItems((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const addLineItem = () => {
    setLineItems((prev) => [
      ...prev,
      {
        productName: "",
        sizeOrSpec: "",
        quantity: 1,
        unit: "pcs",
        unitPrice: 0,
        priceType: "QUOTED_BY_US",
        needsVerification: false,
      },
    ]);
  };

  const removeLineItem = (idx: number) => {
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const jumpToTimestamp = (sec: number) => {
    playerRef.current?.seekTo(sec, true);
    toast(`Jumped audio to ${formatDuration(sec)}`, "info");
  };

  const applyLastOrderItems = () => {
    const items = call?.intelligence?.sameAsLastOrderItems || [];
    if (items.length === 0) return;
    setLineItems(
      items.map((item) => ({
        productName: item.productName,
        sizeOrSpec: item.sizeOrSpec,
        quantity: item.lastQuantity,
        unit: item.lastUnit || "pcs",
        unitPrice: item.lastUnitPrice,
        priceType: "CUSTOMER_REQUESTED",
        historicalUnitPrice: item.lastUnitPrice,
        needsVerification: true,
      }))
    );
    toast("Loaded items from previous order — verify rates", "info");
  };

  const handleCopyWhatsApp = async () => {
    const message = formatWhatsAppQuote({
      referenceCode: call?.quote?.referenceCode,
      firmName: firmName || formatPhoneDisplay(call?.phoneNumber || ""),
      contactName,
      type: intent === "NEW_ORDER" ? "ORDER" : "QUOTATION",
      items: lineItems.filter((li) => li.productName.trim()),
      taxRate,
      followUpPromise: followUpPromise || null,
      companyName,
    });
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      toast("WhatsApp quote copied to clipboard");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast("Could not copy to clipboard", "error");
    }
  };

  const handleRetryAI = async () => {
    if (!call) return;
    setRetrying(true);
    try {
      const res = await fetch(`/api/v1/calls/${call.id}/process`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "AI processing failed", "error");
      } else {
        toast(`Re-processed via ${json.engine === "DEMO_MOCK" ? "Demo Mock AI" : "Local AI"}`);
      }
      // Reload fresh call detail
      const fresh = await fetch(`/api/v1/calls/${call.id}`).then((r) => r.json());
      if (fresh.call) hydrate(fresh.call);
      onUpdated();
    } catch {
      toast("AI retry failed", "error");
    } finally {
      setRetrying(false);
    }
  };

  const handleIgnore = async () => {
    if (!call) return;
    setIgnoring(true);
    try {
      const res = await fetch(`/api/v1/calls/${call.id}/ignore`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isPersonal }),
      });
      if (!res.ok) throw new Error("Failed");
      toast(isPersonal ? "Marked as personal call" : "Call ignored", "info");
      onUpdated();
      onClose();
    } catch {
      toast("Could not update call", "error");
    } finally {
      setIgnoring(false);
    }
  };

  const handleApprove = async () => {
    if (!call) return;
    const validItems = lineItems.filter((li) => li.productName.trim().length > 0);
    setSaving(true);
    try {
      const res = await fetch(`/api/v1/calls/${call.id}/approve`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firmName: firmName.trim(),
          contactName: contactName.trim(),
          billingName: billingName.trim(),
          gstin: gstin.trim(),
          deliveryAddress: deliveryAddress.trim(),
          city: city.trim(),
          intent,
          isPersonal,
          pipelineStage,
          followUpPromise: followUpPromise.trim() || null,
          followUpDueAt: followUpDueAt ? new Date(followUpDueAt).toISOString() : null,
          documentType: intent === "NEW_ORDER" ? "ORDER" : "QUOTATION",
          taxRate,
          lineItems: validItems.map((li) => ({
            id: li.id,
            productName: li.productName.trim(),
            sizeOrSpec: li.sizeOrSpec || "",
            quantity: Number(li.quantity) || 1,
            unit: li.unit || "pcs",
            unitPrice: Number(li.unitPrice) || 0,
            priceType: li.priceType || "CONFIRMED",
            audioTimestampSec: li.audioTimestampSec ?? null,
            historicalUnitPrice: li.historicalUnitPrice ?? null,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to approve call", "error");
        return;
      }
      const refMsg = json.quote?.referenceCode ? ` · ${json.quote.referenceCode}` : "";
      const corrMsg =
        json.correctionsLogged > 0
          ? ` (${json.correctionsLogged} AI correction${json.correctionsLogged > 1 ? "s" : ""} saved)`
          : "";
      toast(`Synced to CRM${refMsg}${corrMsg}`);
      onUpdated();
      onClose();
    } catch {
      toast("Network error approving call", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Call Detail Drawer"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/35 backdrop-blur-[1px] transition-opacity"
        onClick={onClose}
      />

      {/* Slide-Over Panel */}
      <div className="relative z-10 flex h-full w-full max-w-[680px] flex-col bg-[var(--cs-bg)] border-l border-[var(--cs-border)]">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[var(--cs-border)]">
          <div className="min-w-0">
            <div className="flex items-center flex-wrap gap-2">
              <h2 className="text-[18px] font-bold tracking-tight truncate">
                {firmName || call?.lead?.firmName || formatPhoneDisplay(call?.phoneNumber || "")}
              </h2>
              {badge && <StatusPill label={badge.label} tone={badge.tone} />}
              {call?.aiEngineUsed === "DEMO_MOCK" && (
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-[var(--cs-surface)] text-[var(--cs-muted)] border border-[var(--cs-border)]">
                  Demo Mock AI
                </span>
              )}
              {call?.aiEngineUsed === "GEMINI_FREE" && (
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded pill-emerald">
                  Gemini Free Tier
                </span>
              )}
              {call?.aiEngineUsed === "LOCAL" && (
                <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded pill-emerald">
                  Local AI
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center flex-wrap gap-x-3 gap-y-1 text-[12px] text-[var(--cs-muted)] tabular-nums">
              <span>{formatPhoneDisplay(call?.phoneNumber || "")}</span>
              {call && <span>SIM {call.simSlot}</span>}
              {call && call.durationSec > 0 && <span>{formatDuration(call.durationSec)}</span>}
              {call?.language && call.language !== "unknown" && (
                <span className="uppercase">{call.language}</span>
              )}
              {call?.recordingConsent && (
                <span className="inline-flex items-center gap-1 text-[#05944f]">
                  <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.5} />
                  Consent logged
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            id="drawer-close-btn"
            className="rounded-lg p-2 text-[var(--cs-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-surface)] transition-colors"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {loading || !call ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-16 rounded-xl bg-[var(--cs-surface)]" />
              <div className="h-36 rounded-xl bg-[var(--cs-surface)]" />
              <div className="h-44 rounded-xl bg-[var(--cs-surface)]" />
            </div>
          ) : (
            <>
              {/* Honest AI Failure State */}
              {call.status === "FAILED" && (
                <div className="rounded-xl border border-[#e11900]/25 bg-[var(--cs-crimson-bg)] p-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-2.5 text-sm">
                    <AlertTriangle
                      className="w-4 h-4 text-[#e11900] shrink-0 mt-0.5"
                      strokeWidth={1.75}
                    />
                    <div>
                      <div className="font-semibold text-[#c61700] dark:text-[#ff6b57]">
                        AI processing failed — manual review enabled
                      </div>
                      <p className="text-xs mt-1 opacity-90">{call.aiError}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleRetryAI}
                    disabled={retrying}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-3 py-1.5 text-xs font-semibold shrink-0 hover:opacity-90 disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${retrying ? "animate-spin" : ""}`}
                      strokeWidth={1.75}
                    />
                    Retry
                  </button>
                </div>
              )}

              {/* Compact Dark Audio Player */}
              {call.audioUrl ? (
                <AudioPlayer
                  ref={playerRef}
                  src={call.audioUrl}
                  initialDurationSec={call.durationSec}
                />
              ) : (
                <div className="rounded-xl bg-[var(--cs-surface)] px-4 py-3 text-xs text-[var(--cs-muted)] flex items-center justify-between">
                  <span>No audio recording attached for this call.</span>
                  {call.direction !== "MISSED" && (
                    <button
                      type="button"
                      onClick={handleRetryAI}
                      disabled={retrying}
                      className="text-[var(--cs-ink)] font-semibold hover:underline"
                    >
                      Run AI
                    </button>
                  )}
                </div>
              )}

              {/* Customer Intelligence Banner */}
              {call.intelligence &&
                (call.intelligence.isRepeatCustomer ||
                  call.intelligence.sameAsLastOrderDetected ||
                  call.intelligence.upsellOpportunities.length > 0) && (
                  <div className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <Repeat className="w-3.5 h-3.5 text-[#05944f]" strokeWidth={1.75} />
                        <span>
                          {call.intelligence.isRepeatCustomer
                            ? `Repeat Buyer · ${call.intelligence.totalOrders} past order${call.intelligence.totalOrders === 1 ? "" : "s"} (${formatINR(call.intelligence.totalRevenue, 0)})`
                            : "Customer Intelligence"}
                        </span>
                      </div>
                      {call.intelligence.sameAsLastOrderDetected && (
                        <button
                          type="button"
                          onClick={applyLastOrderItems}
                          className="inline-flex items-center gap-1 rounded-md bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-2.5 py-1 text-[11px] font-semibold hover:opacity-90"
                        >
                          <Sparkles className="w-3 h-3" strokeWidth={1.75} />
                          Load last order ({call.intelligence.lastOrderRef})
                        </button>
                      )}
                    </div>
                    {call.intelligence.upsellOpportunities.map((u, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 text-xs text-[var(--cs-muted)]"
                      >
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#05944f] shrink-0 mt-0.5" />
                        <span>
                          <strong className="text-[var(--cs-ink)] font-medium">
                            Upsell:
                          </strong>{" "}
                          {u.title} — {u.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

              {/* Summary Strip */}
              {call.summary && (
                <div className="text-[13px] leading-relaxed text-[var(--cs-muted)] border-l-2 border-[var(--cs-ink)] pl-3">
                  {call.summary}
                </div>
              )}

              {/* Editable AI Extracted CRM Card */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                    CRM Details
                  </h3>
                  <div className="flex items-center gap-2">
                    <ConfidenceBadge score={call.confidenceScore} />
                    <label className="inline-flex items-center gap-1.5 text-xs text-[var(--cs-muted)] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={isPersonal}
                        onChange={(e) => setIsPersonal(e.target.checked)}
                        className="rounded border-[var(--cs-border)] accent-black"
                      />
                      Personal call
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-[var(--cs-surface)] p-4 border border-[var(--cs-border)]">
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      <span>Firm Name</span>
                      <ConfidenceBadge score={call.fieldConfidence?.firmName} />
                    </label>
                    <input
                      value={firmName}
                      onChange={(e) => setFirmName(e.target.value)}
                      placeholder="e.g., Sharma Enterprises"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      Contact Person
                    </label>
                    <input
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="e.g., Rajesh Sharma"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      <span>Billing Name</span>
                      <ConfidenceBadge score={call.fieldConfidence?.billingName} />
                    </label>
                    <input
                      value={billingName}
                      onChange={(e) => setBillingName(e.target.value)}
                      placeholder="Legal billing entity"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      GSTIN (Encrypted at rest)
                    </label>
                    <input
                      value={gstin}
                      onChange={(e) => setGstin(e.target.value.toUpperCase())}
                      placeholder="07AADCS7821K1Z8"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums uppercase focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="flex items-center justify-between text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      <span>Delivery Address</span>
                      <ConfidenceBadge score={call.fieldConfidence?.deliveryAddress} />
                    </label>
                    <input
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Industrial Area / Plot / Pincode"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="flex items-center justify-between text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      <span>Intent</span>
                      <ConfidenceBadge score={call.fieldConfidence?.intent} />
                    </label>
                    <select
                      value={intent}
                      onChange={(e) => setIntent(e.target.value)}
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    >
                      {Object.entries(INTENT_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      Pipeline Stage
                    </label>
                    <select
                      value={pipelineStage}
                      onChange={(e) => setPipelineStage(e.target.value)}
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    >
                      {PIPELINE_STAGES.map((stage) => (
                        <option key={stage} value={stage}>
                          {PIPELINE_LABELS[stage]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      Follow-Up Promise
                    </label>
                    <input
                      value={followUpPromise}
                      onChange={(e) => setFollowUpPromise(e.target.value)}
                      placeholder="e.g., Send GST quote by evening"
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-[var(--cs-muted)] mb-1">
                      Reminder Due
                    </label>
                    <input
                      type="datetime-local"
                      value={followUpDueAt}
                      onChange={(e) => setFollowUpDueAt(e.target.value)}
                      className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums focus:border-[var(--cs-ink)] outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Inline Editable Line Items Table */}
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                    Line Items ({lineItems.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addLineItem}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--cs-border)] px-2.5 py-1 text-xs font-medium hover:bg-[var(--cs-surface)] transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                    Add item
                  </button>
                </div>

                {lineItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--cs-border)] p-6 text-center text-xs text-[var(--cs-muted)]">
                    No line items extracted yet. Click <strong>Add item</strong> to draft a quotation or order.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {lineItems.map((item, idx) => (
                      <div
                        key={item.id ?? `new-${idx}`}
                        className={`rounded-xl border p-3 space-y-2.5 ${
                          item.needsVerification
                            ? "border-[#f59e0b]/40 bg-[var(--cs-amber-bg)]/40"
                            : "border-[var(--cs-border)] bg-[var(--cs-bg)]"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            {item.audioTimestampSec !== null &&
                              item.audioTimestampSec !== undefined &&
                              call.audioUrl && (
                                <button
                                  type="button"
                                  onClick={() => jumpToTimestamp(item.audioTimestampSec!)}
                                  className="inline-flex items-center gap-1 rounded-full pill-amber px-2 py-0.5 text-[11px] font-semibold tabular-nums hover:opacity-80 transition-opacity"
                                  title="Jump audio to exact moment price was discussed"
                                >
                                  <Play className="w-2.5 h-2.5 fill-current" />
                                  {formatDuration(item.audioTimestampSec)}
                                </button>
                              )}
                            <ConfidenceBadge score={item.confidence} />
                            {item.historicalUnitPrice ? (
                              <span className="text-[11px] text-[var(--cs-muted)] tabular-nums">
                                Last price: {formatINR(item.historicalUnitPrice)}
                              </span>
                            ) : null}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeLineItem(idx)}
                            className="p-1 text-[var(--cs-muted)] hover:text-[#e11900] transition-colors"
                            aria-label="Remove line item"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.5} />
                          </button>
                        </div>

                        <div className="grid grid-cols-12 gap-2">
                          <input
                            value={item.productName}
                            onChange={(e) =>
                              updateLineItem(idx, { productName: e.target.value })
                            }
                            placeholder="Product name"
                            aria-label="Product name"
                            className="col-span-12 sm:col-span-6 rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5 text-sm font-medium focus:border-[var(--cs-ink)] outline-none"
                          />
                          <input
                            value={item.sizeOrSpec}
                            onChange={(e) =>
                              updateLineItem(idx, { sizeOrSpec: e.target.value })
                            }
                            placeholder="Size / Spec"
                            aria-label="Size or specification"
                            className="col-span-12 sm:col-span-6 rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5 text-sm focus:border-[var(--cs-ink)] outline-none"
                          />
                          <input
                            type="number"
                            min={1}
                            value={item.quantity}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                quantity: Number(e.target.value),
                              })
                            }
                            aria-label="Quantity"
                            className="col-span-3 rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5 text-sm tabular-nums focus:border-[var(--cs-ink)] outline-none"
                          />
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(e) =>
                              updateLineItem(idx, {
                                unitPrice: Number(e.target.value),
                                needsVerification: false,
                              })
                            }
                            aria-label={`Unit price INR for ${item.productName}`}
                            id={`line-item-price-${idx}`}
                            className="col-span-4 rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2.5 py-1.5 text-sm font-semibold tabular-nums focus:border-[var(--cs-ink)] outline-none"
                          />
                          <select
                            value={item.priceType}
                            onChange={(e) =>
                              updateLineItem(idx, { priceType: e.target.value })
                            }
                            aria-label="Price type"
                            className="col-span-5 rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-2 py-1.5 text-xs focus:border-[var(--cs-ink)] outline-none"
                          >
                            <option value="QUOTED_BY_US">Quoted by Us</option>
                            <option value="CUSTOMER_REQUESTED">Customer Asked</option>
                            <option value="NEGOTIATED">Negotiated</option>
                            <option value="CONFIRMED">Confirmed</option>
                          </select>
                        </div>
                        <div className="text-right text-xs text-[var(--cs-muted)] tabular-nums">
                          Line total:{" "}
                          <strong className="text-[var(--cs-ink)]">
                            {formatINR((item.quantity || 0) * (item.unitPrice || 0))}
                          </strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {lineItems.length > 0 && (
                  <div className="rounded-xl bg-[var(--cs-surface)] px-4 py-3 flex items-center justify-between flex-wrap gap-2 text-xs tabular-nums">
                    <div className="flex items-center gap-3 text-[var(--cs-muted)]">
                      <span>Subtotal {formatINR(subtotal)}</span>
                      <label className="inline-flex items-center gap-1">
                        GST
                        <input
                          type="number"
                          min={0}
                          max={28}
                          value={taxRate}
                          onChange={(e) => setTaxRate(Number(e.target.value) || 0)}
                          className="w-12 rounded border border-[var(--cs-border)] bg-[var(--cs-bg)] px-1.5 py-0.5 text-center"
                        />
                        % ({formatINR(taxAmount)})
                      </label>
                    </div>
                    <div className="text-sm font-bold">
                      Total {formatINR(grandTotal)}
                    </div>
                  </div>
                )}
              </section>

              {/* Collapsible Hindi/English/Hinglish Transcript */}
              {call.transcript && call.transcript.length > 0 && (
                <section className="rounded-xl border border-[var(--cs-border)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setTranscriptOpen((v) => !v)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[var(--cs-surface)] transition-colors"
                  >
                    <span className="text-[12px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                      Speaker Transcript ({call.transcript.length} segments)
                    </span>
                    {transcriptOpen ? (
                      <ChevronUp className="w-4 h-4 text-[var(--cs-muted)]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--cs-muted)]" />
                    )}
                  </button>
                  {transcriptOpen && (
                    <div className="divide-y divide-[var(--cs-border)] border-t border-[var(--cs-border)] bg-[var(--cs-surface)]/40">
                      {call.transcript.map((seg, i) => (
                        <div key={i} className="px-4 py-3 text-[13px] space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--cs-muted)]">
                              {seg.speaker === "REP" ? "Sales Rep" : "Customer"}
                            </span>
                            {call.audioUrl && (
                              <button
                                type="button"
                                onClick={() => jumpToTimestamp(seg.startSec)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--cs-muted)] hover:text-[var(--cs-ink)] tabular-nums"
                              >
                                <Play className="w-2.5 h-2.5 fill-current" />
                                {formatDuration(seg.startSec)}
                              </button>
                            )}
                          </div>
                          <p className="leading-relaxed">
                            {renderHighlightedText(seg.text, seg.highlights)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              )}
            </>
          )}
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="border-t border-[var(--cs-border)] bg-[var(--cs-bg)] px-6 py-3.5 flex items-center justify-between gap-2 flex-wrap">
          <button
            type="button"
            onClick={handleIgnore}
            disabled={ignoring || saving || !call}
            className="rounded-lg border border-[var(--cs-border)] px-3.5 py-2 text-[13px] font-medium text-[var(--cs-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-surface)] transition-colors disabled:opacity-50"
          >
            {ignoring ? "Ignoring..." : "Ignore Call"}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyWhatsApp}
              disabled={lineItems.length === 0 || !call}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cs-border)] px-3.5 py-2 text-[13px] font-medium hover:bg-[var(--cs-surface)] transition-colors disabled:opacity-40"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-[#05944f]" strokeWidth={2} />
              ) : (
                <Copy className="w-3.5 h-3.5" strokeWidth={1.5} />
              )}
              Copy WhatsApp Quote
            </button>
            <button
              type="button"
              onClick={handleApprove}
              disabled={saving || !call}
              id="approve-crm-btn"
              className="rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-[13px] font-semibold hover:opacity-90 active:scale-[0.99] transition-all disabled:opacity-50"
            >
              {saving ? "Syncing..." : "Approve & Push to CRM"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
