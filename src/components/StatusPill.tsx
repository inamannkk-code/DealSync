"use client";

import React from "react";

export function StatusPill({
  label,
  tone,
}: {
  label: string;
  tone: "emerald" | "amber" | "crimson" | "neutral";
}) {
  const cls =
    tone === "emerald"
      ? "pill-emerald"
      : tone === "amber"
        ? "pill-amber"
        : tone === "crimson"
          ? "pill-crimson"
          : "pill-neutral";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase whitespace-nowrap ${cls}`}
    >
      {label}
    </span>
  );
}

export function getCallBadge(call: {
  status: string;
  direction: string;
  isPersonal?: boolean;
  intent?: string;
}): { label: string; tone: "emerald" | "amber" | "crimson" | "neutral" } {
  if (call.direction === "MISSED" && call.status !== "SYNCED" && call.status !== "IGNORED") {
    return { label: "MISSED", tone: "crimson" };
  }
  if (call.status === "FAILED") {
    return { label: "AI FAILED", tone: "crimson" };
  }
  if (call.status === "SYNCED") {
    return { label: "SYNCED", tone: "emerald" };
  }
  if (call.status === "IGNORED" || call.isPersonal) {
    return { label: call.isPersonal ? "PERSONAL" : "IGNORED", tone: "neutral" };
  }
  if (call.status === "TRANSCRIBING") {
    return { label: "PROCESSING", tone: "amber" };
  }
  if (call.status === "QUEUED") {
    return { label: "QUEUED", tone: "neutral" };
  }
  return { label: "VERIFY PRICE", tone: "amber" };
}

export function getQuoteBadge(status: string): {
  label: string;
  tone: "emerald" | "amber" | "crimson" | "neutral";
} {
  switch (status) {
    case "APPROVED":
    case "COMPLETED":
      return { label: status, tone: "emerald" };
    case "SENT":
    case "DRAFT":
      return { label: status, tone: "amber" };
    case "LOST":
      return { label: "LOST", tone: "crimson" };
    default:
      return { label: status, tone: "neutral" };
  }
}

export function ConfidenceBadge({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) return null;
  const pct = Math.round(score * 100);
  const tone = pct >= 85 ? "emerald" : pct >= 65 ? "amber" : "crimson";
  return (
    <span
      className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
        tone === "emerald"
          ? "pill-emerald"
          : tone === "amber"
            ? "pill-amber"
            : "pill-crimson"
      }`}
      title="AI extraction confidence"
    >
      {pct}%
    </span>
  );
}
