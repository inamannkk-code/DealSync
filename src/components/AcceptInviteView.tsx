"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { PhoneCall } from "lucide-react";
import { useToast } from "./Toast";

export function AcceptInviteView({ token }: { token: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/auth/accept-invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, name, phone, password }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to accept invite");
        return;
      }
      toast("Account activated! Welcome to CallSync.");
      router.push("/");
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[var(--cs-bg)] px-4">
      <div className="w-full max-w-[400px] space-y-6">
        <div className="text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] mb-4">
            <PhoneCall className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">Join CallSync CRM</h1>
          <p className="mt-1 text-sm text-[var(--cs-muted)]">
            Set up your team member profile to get started.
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
              Full Name
            </label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
              Mobile Number (optional)
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98..."
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2.5 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
              Create Password (min 8 characters)
            </label>
            <input
              type="password"
              minLength={8}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
          >
            {submitting ? "Activating..." : "Activate Account"}
          </button>
        </form>
      </div>
    </div>
  );
}
