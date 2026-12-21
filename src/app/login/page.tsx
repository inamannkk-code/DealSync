"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneCall, Lock } from "lucide-react";
import { useToast } from "@/components/Toast";

const DEMO_ACCOUNTS = [
  { label: "Admin", email: "admin@callsync.in", pass: "CallSync@2026" },
  { label: "Manager", email: "manager@callsync.in", pass: "Manager@2026" },
  { label: "Sales Rep", email: "sales@callsync.in", pass: "Sales@2026" },
];

export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Sign in failed");
        return;
      }
      toast(`Welcome back, ${json.user.name}`);
      router.push("/");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--cs-bg)] px-4">
      <div className="w-full max-w-[400px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] mb-4">
            <PhoneCall className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <h1 className="text-[24px] font-bold tracking-tight">Sign in to CallSync</h1>
          <p className="mt-1 text-[13.5px] text-[var(--cs-muted)]">
            B2B Sales Intelligence &amp; Call-to-CRM Platform
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-6 space-y-4"
        >
          {error && (
            <div className="rounded-lg pill-crimson px-3 py-2 text-xs font-medium">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
              Work Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--cs-ink)]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2.5 text-sm outline-none focus:border-[var(--cs-ink)]"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
            {submitting ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="space-y-2 text-center">
          <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--cs-muted)]">
            Local demo accounts (click to autofill)
          </div>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cs-surface)] transition-colors"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
