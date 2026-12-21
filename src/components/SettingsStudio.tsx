"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  UploadCloud,
  Cpu,
  BarChart3,
  Users,
  Smartphone,
  ShieldCheck,
  Check,
  Copy,
  RefreshCw,
  Eye,
  EyeOff,
  Database,
  RotateCcw,
  Ban,
  Plus,
  ArrowRight,
  AlertTriangle,
} from "lucide-react";
import { AppShell } from "./AppShell";
import { AnalyticsPanel } from "./AnalyticsPanel";
import { StatusPill } from "./StatusPill";
import { useToast } from "./Toast";
import { formatDateTime } from "@/lib/format";

type TabId = "upload" | "ai" | "analytics" | "team" | "devices" | "security";

const TABS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string; strokeWidth?: number }> }[] = [
  { id: "upload", label: "Upload & Test", icon: UploadCloud },
  { id: "ai", label: "AI Engine", icon: Cpu },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "team", label: "Team & Roles", icon: Users },
  { id: "devices", label: "Android Devices", icon: Smartphone },
  { id: "security", label: "Backups & Audit", icon: ShieldCheck },
];

interface SettingsDTO {
  companyName: string;
  companyGstin: string;
  companyAddress: string;
  companyPhone: string;
  aiMode: "GEMINI_FREE" | "LOCAL" | "DEMO_MOCK";
  effectiveAiMode?: "GEMINI_FREE" | "LOCAL" | "DEMO_MOCK";
  envAi?: {
    envAiProvider: string | null;
    geminiKeyConfigured: boolean;
    groqKeyConfigured: boolean;
    openRouterKeyConfigured: boolean;
    geminiModel: string;
    geminiFallbackModel: string;
  };
  ollamaUrl: string;
  ollamaModel: string;
  whisperMode: "HTTP" | "CLI";
  whisperEndpoint: string;
  whisperCliPath: string;
  minCallDurationSec: number;
  defaultTaxRate: number;
  requireConsent: boolean;
  encryptAudioAtRest: boolean;
  apiKeyPrefix: string;
  apiKey: string;
  strongEncryptionConfigured: boolean;
  dbProvider: string;
}

export function SettingsStudio() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const initialTab = (searchParams.get("tab") as TabId) || "upload";
  const [tab, setTab] = useState<TabId>(
    TABS.some((t) => t.id === initialTab) ? initialTab : "upload"
  );

  // --- Shared Settings ---
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  // --- Upload State ---
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [phoneNumber, setPhoneNumber] = useState("+91 98111 22334");
  const [direction, setDirection] = useState<"INBOUND" | "OUTBOUND">("INBOUND");
  const [simSlot, setSimSlot] = useState(1);
  const [durationSec, setDurationSec] = useState(65);
  const [consentChecked, setConsentChecked] = useState(true);
  const [autoProcess, setAutoProcess] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [lastUploadedCall, setLastUploadedCall] = useState<{
    id: string;
    status: string;
    engine?: string;
    error?: string;
  } | null>(null);

  // --- AI Test State ---
  const [testingAI, setTestingAI] = useState(false);
  const [aiProbe, setAiProbe] = useState<{
    ollama: { ok: boolean; models: string[]; error?: string };
    whisper: { ok: boolean; mode: string; error?: string };
    gemini?: {
      ok: boolean;
      configured: boolean;
      primaryModel: string;
      fallbackModel: string;
      error?: string;
    };
    checkedAt: string;
  } | null>(null);

  // --- Team State ---
  const [members, setMembers] = useState<
    { id: string; name: string; email: string; role: string; active: boolean; _count?: { assignedCalls: number; ownedQuotes: number } }[]
  >([]);
  const [invites, setInvites] = useState<
    { id: string; email: string; role: string; expiresAt: string }[]
  >([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"ADMIN" | "MANAGER" | "SALESPERSON">("SALESPERSON");
  const [createdInviteUrl, setCreatedInviteUrl] = useState("");

  // --- Devices State ---
  const [devices, setDevices] = useState<
    {
      id: string;
      name: string;
      deviceIdentifier: string;
      keyPrefix: string;
      status: string;
      callCount: number;
      lastSyncAt: string | null;
      simSlots: { slot: number; label: string; carrier?: string }[];
      assignedUser?: { name: string } | null;
    }[]
  >([]);
  const [newDeviceName, setNewDeviceName] = useState("");
  const [newDeviceId, setNewDeviceId] = useState("");
  const [createdDeviceToken, setCreatedDeviceToken] = useState("");

  // --- Backups & Audit State ---
  const [backups, setBackups] = useState<
    { id: string; filename: string; sizeBytes: number; checksumSha256: string; type: string; createdAt: string }[]
  >([]);
  const [auditLogs, setAuditLogs] = useState<
    { id: string; actorLabel: string; action: string; entityType: string | null; entityId: string | null; createdAt: string }[]
  >([]);
  const [corrections, setCorrections] = useState<
    { id: string; fieldName: string; aiValue: string | null; correctedValue: string | null; createdAt: string; user?: { name: string } | null }[]
  >([]);

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/v1/settings");
    if (res.status === 401) {
      router.push("/login");
      return;
    }
    if (res.ok) {
      const json = await res.json();
      setSettings(json.settings);
    }
  }, [router]);

  const loadTeam = useCallback(async () => {
    const res = await fetch("/api/v1/team");
    if (res.ok) {
      const json = await res.json();
      setMembers(json.members || []);
      setInvites(json.invitations || []);
    }
  }, []);

  const loadDevices = useCallback(async () => {
    const res = await fetch("/api/v1/devices");
    if (res.ok) {
      const json = await res.json();
      setDevices(json.devices || []);
    }
  }, []);

  const loadSecurity = useCallback(async () => {
    const [bRes, aRes] = await Promise.all([
      fetch("/api/v1/backups"),
      fetch("/api/v1/audit"),
    ]);
    if (bRes.ok) {
      const bJson = await bRes.json();
      setBackups(bJson.backups || []);
    }
    if (aRes.ok) {
      const aJson = await aRes.json();
      setAuditLogs(aJson.auditLogs || []);
      setCorrections(aJson.corrections || []);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadSettings();
    }, 0);
    return () => clearTimeout(t);
  }, [loadSettings]);

  useEffect(() => {
    const t = setTimeout(() => {
      if (tab === "team") void loadTeam();
      if (tab === "devices") void loadDevices();
      if (tab === "security") void loadSecurity();
    }, 0);
    return () => clearTimeout(t);
  }, [tab, loadTeam, loadDevices, loadSecurity]);

  const handleFileChosen = (file: File | null) => {
    setSelectedFile(file);
    if (!file) return;
    // Best-effort browser duration detection
    const objUrl = URL.createObjectURL(file);
    const audio = new Audio(objUrl);
    audio.onloadedmetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDurationSec(Math.round(audio.duration));
      }
      URL.revokeObjectURL(objUrl);
    };
    audio.onerror = () => URL.revokeObjectURL(objUrl);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      toast("Please choose an audio file first", "error");
      return;
    }
    setUploading(true);
    setLastUploadedCall(null);
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("phone_number", phoneNumber);
      fd.append("direction", direction);
      fd.append("sim_slot", String(simSlot));
      fd.append("duration_sec", String(durationSec));
      fd.append("recording_consent", String(consentChecked));
      fd.append("timestamp", new Date().toISOString());

      const upRes = await fetch("/api/v1/calls/upload", {
        method: "POST",
        body: fd,
      });
      const upJson = await upRes.json();
      if (!upRes.ok) {
        toast(upJson.error || "Upload failed", "error");
        return;
      }

      const callId = upJson.call.id;
      if (autoProcess && !upJson.belowMinDuration) {
        const prRes = await fetch(`/api/v1/calls/${callId}/process`, {
          method: "POST",
        });
        const prJson = await prRes.json();
        if (!prRes.ok) {
          setLastUploadedCall({
            id: callId,
            status: "FAILED",
            error: prJson.error,
          });
          toast("Uploaded, but AI failed — review manually in Live Feed", "error");
        } else {
          setLastUploadedCall({
            id: callId,
            status: prJson.call?.status || "NEEDS_REVIEW",
            engine: prJson.engine,
          });
          toast(
            `Call uploaded & processed via ${prJson.engine === "DEMO_MOCK" ? "Demo Mock AI" : "Local AI"}`
          );
        }
      } else {
        setLastUploadedCall({ id: callId, status: upJson.call.status });
        toast(
          upJson.belowMinDuration
            ? `Saved as ignored (< ${upJson.minCallDurationSec}s filter)`
            : "Call uploaded to queue"
        );
      }
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      toast("Network error during upload", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleSaveSettings = async (extra?: Record<string, unknown>) => {
    if (!settings) return;
    setSavingSettings(true);
    try {
      const res = await fetch("/api/v1/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: settings.companyName,
          companyGstin: settings.companyGstin,
          companyAddress: settings.companyAddress,
          companyPhone: settings.companyPhone,
          aiMode: settings.aiMode,
          ollamaUrl: settings.ollamaUrl,
          ollamaModel: settings.ollamaModel,
          whisperMode: settings.whisperMode,
          whisperEndpoint: settings.whisperEndpoint,
          whisperCliPath: settings.whisperCliPath,
          minCallDurationSec: Number(settings.minCallDurationSec) || 0,
          defaultTaxRate: Number(settings.defaultTaxRate) || 18,
          requireConsent: settings.requireConsent,
          encryptAudioAtRest: settings.encryptAudioAtRest,
          ...extra,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast(json.error || "Failed to save settings", "error");
        return;
      }
      setSettings((prev) => (prev ? { ...prev, ...json.settings } : prev));
      toast(extra?.regenerateApiKey ? "New API key generated" : "Settings saved");
    } catch {
      toast("Could not save settings", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const handleTestAI = async () => {
    if (!settings) return;
    setTestingAI(true);
    try {
      const res = await fetch("/api/v1/settings/test-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ollamaUrl: settings.ollamaUrl,
          ollamaModel: settings.ollamaModel,
          whisperMode: settings.whisperMode,
          whisperEndpoint: settings.whisperEndpoint,
          whisperCliPath: settings.whisperCliPath,
        }),
      });
      const json = await res.json();
      setAiProbe(json);
    } catch {
      toast("Failed to probe AI services", "error");
    } finally {
      setTestingAI(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/team/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: inviteEmail, role: inviteRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Could not create invite", "error");
      return;
    }
    setCreatedInviteUrl(json.inviteUrl);
    setInviteEmail("");
    toast("Invitation link created");
    loadTeam();
  };

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/v1/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: newDeviceName,
        deviceIdentifier: newDeviceId,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Device registration failed", "error");
      return;
    }
    setCreatedDeviceToken(json.deviceToken);
    setNewDeviceName("");
    setNewDeviceId("");
    toast("Android device registered");
    loadDevices();
  };

  const handleRevokeDevice = async (id: string) => {
    const res = await fetch(`/api/v1/devices/${id}/revoke`, { method: "POST" });
    if (res.ok) {
      toast("Device token revoked", "info");
      loadDevices();
    } else {
      toast("Could not revoke device", "error");
    }
  };

  const handleCreateBackup = async () => {
    const res = await fetch("/api/v1/backups", { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Backup failed", "error");
      return;
    }
    toast("Database backup created");
    loadSecurity();
  };

  const handleRestoreBackup = async (id: string) => {
    const res = await fetch(`/api/v1/backups/${id}/restore`, { method: "POST" });
    const json = await res.json();
    if (!res.ok) {
      toast(json.error || "Restore failed", "error");
      return;
    }
    toast(`Database restored from ${json.restoredFrom}`);
    loadSecurity();
  };

  const sampleCurl = `curl -X POST "${typeof window !== "undefined" ? window.location.origin : "http://localhost:3000"}/api/v1/calls/upload" \\
  -H "x-api-key: ${settings?.apiKey || "YOUR_API_KEY"}" \\
  -H "Idempotency-Key: android-call-unique-id-001" \\
  -F "file=@recording.m4a" \\
  -F "phone_number=+919811245678" \\
  -F "direction=INBOUND" \\
  -F "duration_sec=85" \\
  -F "sim_slot=1" \\
  -F "recording_consent=true"`;

  return (
    <AppShell aiMode={settings?.aiMode}>
      <header className="mb-6">
        <h1 className="text-[28px] font-bold tracking-tight leading-tight">
          Test Upload &amp; Settings
        </h1>
        <p className="mt-1 text-[14px] text-[var(--cs-muted)]">
          Test call audio uploads, configure AI engines, review analytics, and manage team security.
        </p>
      </header>

      {/* Studio Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-6 border-b border-[var(--cs-border)]">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-2 whitespace-nowrap rounded-lg px-3.5 py-2 text-[13px] font-medium transition-colors ${
                active
                  ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]"
                  : "text-[var(--cs-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-surface)]"
              }`}
            >
              <Icon className="w-4 h-4" strokeWidth={1.6} />
              {label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: UPLOAD & TEST */}
      {tab === "upload" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form
            onSubmit={handleUploadSubmit}
            className="lg:col-span-2 rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-6 space-y-5"
          >
            {/* Drag & Drop Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const f = e.dataTransfer.files?.[0] || null;
                handleFileChosen(f);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`cursor-pointer rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                dragActive
                  ? "border-[var(--cs-ink)] bg-[var(--cs-bg)]"
                  : "border-[var(--cs-border)] bg-[var(--cs-bg)] hover:border-[var(--cs-muted)]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".wav,.mp3,.m4a,.amr,.ogg,.webm,audio/*"
                className="sr-only"
                id="call-audio-input"
                onChange={(e) => handleFileChosen(e.target.files?.[0] || null)}
              />
              <UploadCloud
                className="w-8 h-8 mx-auto text-[var(--cs-muted)] mb-2"
                strokeWidth={1.5}
              />
              {selectedFile ? (
                <div>
                  <div className="text-sm font-semibold">{selectedFile.name}</div>
                  <div className="text-xs text-[var(--cs-muted)] mt-0.5 tabular-nums">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Click to change
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-sm font-semibold">
                    Drop a call recording or click to browse
                  </div>
                  <div className="text-xs text-[var(--cs-muted)] mt-1">
                    Supports .m4a, .mp3, .wav, .amr (max 25 MB)
                  </div>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Customer Phone Number
                </label>
                <input
                  required
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Direction
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(["INBOUND", "OUTBOUND"] as const).map((dir) => (
                    <button
                      key={dir}
                      type="button"
                      onClick={() => setDirection(dir)}
                      className={`rounded-lg py-2 text-xs font-semibold border transition-colors ${
                        direction === dir
                          ? "bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] border-[var(--cs-ink)]"
                          : "bg-[var(--cs-bg)] border-[var(--cs-border)]"
                      }`}
                    >
                      {dir}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Duration (seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  value={durationSec}
                  onChange={(e) => setDurationSec(Number(e.target.value) || 0)}
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  SIM Slot
                </label>
                <select
                  value={simSlot}
                  onChange={(e) => setSimSlot(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
                >
                  <option value={1}>SIM 1 (Primary Business)</option>
                  <option value={2}>SIM 2 (Support / Dispatch)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-[var(--cs-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    onChange={(e) => setConsentChecked(e.target.checked)}
                    className="accent-black"
                  />
                  Recording consent announced &amp; verified
                </label>
                <label className="flex items-center gap-2 text-xs text-[var(--cs-muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoProcess}
                    onChange={(e) => setAutoProcess(e.target.checked)}
                    className="accent-black"
                  />
                  Auto-run AI extraction immediately after upload
                </label>
              </div>

              <button
                type="submit"
                disabled={uploading}
                id="upload-submit-btn"
                className="rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-5 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
              >
                {uploading ? "Uploading & Processing..." : "Upload & Process Call"}
              </button>
            </div>
          </form>

          {/* Status Side Card */}
          <div className="space-y-4">
            <div className="rounded-xl border border-[var(--cs-border)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                  Active AI Engine
                </span>
                <StatusPill
                  label={
                    (settings?.effectiveAiMode || settings?.aiMode) === "GEMINI_FREE"
                      ? "GEMINI FREE"
                      : (settings?.effectiveAiMode || settings?.aiMode) === "LOCAL"
                        ? "LOCAL AI"
                        : "DEMO MOCK"
                  }
                  tone={
                    (settings?.effectiveAiMode || settings?.aiMode) === "DEMO_MOCK"
                      ? "amber"
                      : "emerald"
                  }
                />
              </div>
              <p className="text-xs text-[var(--cs-muted)] leading-relaxed">
                {(settings?.effectiveAiMode || settings?.aiMode) === "GEMINI_FREE"
                  ? `Cloud audio mode: sends recordings directly to ${settings?.envAi?.geminiModel || "gemini-3.8-flash"} (fallback ${settings?.envAi?.geminiFallbackModel || "gemini-3.5-flash-lite"}).`
                  : (settings?.effectiveAiMode || settings?.aiMode) === "LOCAL"
                    ? "Strict local mode: sends recordings to Faster-Whisper + Ollama. Never fabricates data if offline."
                    : "Demo sandbox mode: simulates Hinglish B2B extraction clearly marked DEMO MOCK so you can test end-to-end instantly."}
              </p>
              <button
                type="button"
                onClick={() => setTab("ai")}
                className="text-xs font-semibold underline"
              >
                Configure AI Engine
              </button>
            </div>

            {lastUploadedCall && (
              <div className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Latest Upload</span>
                  <StatusPill
                    label={lastUploadedCall.status}
                    tone={
                      lastUploadedCall.status === "FAILED"
                        ? "crimson"
                        : lastUploadedCall.status === "IGNORED"
                          ? "neutral"
                          : "emerald"
                    }
                  />
                </div>
                {lastUploadedCall.error && (
                  <p className="text-xs text-[#c61700] dark:text-[#ff6b57]">
                    {lastUploadedCall.error}
                  </p>
                )}
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] rounded-lg px-3.5 py-2"
                >
                  Open in Live Feed
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: AI ENGINE */}
      {tab === "ai" && settings && (
        <div className="space-y-6 max-w-3xl">
          <div className="rounded-xl border border-[var(--cs-border)] p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-base font-semibold">AI Extraction Mode</h2>
                <p className="text-xs text-[var(--cs-muted)] mt-0.5">
                  Set <code className="font-mono">AI_PROVIDER=gemini|local|mock</code> in <code className="font-mono">.env.local</code> to override the UI default. Mock AI is strictly isolated.
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestAI}
                disabled={testingAI}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cs-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cs-surface)]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${testingAI ? "animate-spin" : ""}`} />
                Test Connection
              </button>
            </div>

            {settings.envAi && (
              <div className="rounded-lg bg-[var(--cs-surface)] border border-[var(--cs-border)] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>
                  <code className="font-mono">GEMINI_API_KEY</code>:{" "}
                  <strong>{settings.envAi.geminiKeyConfigured ? "Configured" : "Not set"}</strong>
                  {settings.envAi.envAiProvider && (
                    <>
                      {" "}· <code className="font-mono">AI_PROVIDER={settings.envAi.envAiProvider}</code> (active override)
                    </>
                  )}
                </span>
                <StatusPill
                  label={settings.envAi.geminiKeyConfigured ? "KEY READY" : "NO KEY"}
                  tone={settings.envAi.geminiKeyConfigured ? "emerald" : "amber"}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: "GEMINI_FREE",
                    title: "Gemini Free Tier",
                    desc: "Direct audio → gemini-3.8-flash (fallback gemini-3.5-flash-lite). Great for Hinglish/Hindi without local GPU.",
                  },
                  {
                    id: "LOCAL",
                    title: "Local Server",
                    desc: "Self-hosted Faster-Whisper + Ollama. Fails honestly to Manual Review if unreachable.",
                  },
                  {
                    id: "DEMO_MOCK",
                    title: "Demo Mock Mode",
                    desc: "Instant simulated Hinglish B2B extraction for UI testing. Strictly tagged DEMO_MOCK.",
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSettings({ ...settings, aiMode: opt.id })}
                  className={`text-left rounded-xl border p-4 transition-colors ${
                    settings.aiMode === opt.id
                      ? "border-[var(--cs-ink)] bg-[var(--cs-surface)]"
                      : "border-[var(--cs-border)] hover:bg-[var(--cs-surface)]/50"
                  }`}
                >
                  <div className="text-sm font-semibold">{opt.title}</div>
                  <div className="text-xs text-[var(--cs-muted)] mt-1">{opt.desc}</div>
                </button>
              ))}
            </div>

            {aiProbe && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                {aiProbe.gemini && (
                  <div className="rounded-lg bg-[var(--cs-surface)] p-3 text-xs flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">Gemini Free Tier</div>
                      <div className="text-[var(--cs-muted)] mt-0.5">
                        {aiProbe.gemini.ok
                          ? `${aiProbe.gemini.primaryModel} → ${aiProbe.gemini.fallbackModel}`
                          : aiProbe.gemini.error}
                      </div>
                    </div>
                    <StatusPill
                      label={aiProbe.gemini.ok ? "ONLINE" : "OFFLINE"}
                      tone={aiProbe.gemini.ok ? "emerald" : "crimson"}
                    />
                  </div>
                )}
                <div className="rounded-lg bg-[var(--cs-surface)] p-3 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">Ollama</div>
                    <div className="text-[var(--cs-muted)] mt-0.5">
                      {aiProbe.ollama.ok
                        ? `${aiProbe.ollama.models.length} model(s): ${aiProbe.ollama.models.slice(0, 3).join(", ") || "none"}`
                        : aiProbe.ollama.error}
                    </div>
                  </div>
                  <StatusPill
                    label={aiProbe.ollama.ok ? "ONLINE" : "OFFLINE"}
                    tone={aiProbe.ollama.ok ? "emerald" : "crimson"}
                  />
                </div>
                <div className="rounded-lg bg-[var(--cs-surface)] p-3 text-xs flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold">Faster-Whisper ({aiProbe.whisper.mode})</div>
                    <div className="text-[var(--cs-muted)] mt-0.5">
                      {aiProbe.whisper.ok ? "Ready" : aiProbe.whisper.error}
                    </div>
                  </div>
                  <StatusPill
                    label={aiProbe.whisper.ok ? "ONLINE" : "OFFLINE"}
                    tone={aiProbe.whisper.ok ? "emerald" : "crimson"}
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Ollama Base URL
                </label>
                <input
                  value={settings.ollamaUrl}
                  onChange={(e) => setSettings({ ...settings, ollamaUrl: e.target.value })}
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Ollama Model Name
                </label>
                <input
                  value={settings.ollamaModel}
                  onChange={(e) => setSettings({ ...settings, ollamaModel: e.target.value })}
                  placeholder="qwen2.5:7b"
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Whisper Mode
                </label>
                <select
                  value={settings.whisperMode}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      whisperMode: e.target.value as "HTTP" | "CLI",
                    })
                  }
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
                >
                  <option value="HTTP">HTTP Microservice</option>
                  <option value="CLI">Local CLI (faster-whisper)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  {settings.whisperMode === "HTTP" ? "Whisper Endpoint" : "Whisper CLI Binary"}
                </label>
                <input
                  value={
                    settings.whisperMode === "HTTP"
                      ? settings.whisperEndpoint
                      : settings.whisperCliPath
                  }
                  onChange={(e) =>
                    setSettings(
                      settings.whisperMode === "HTTP"
                        ? { ...settings, whisperEndpoint: e.target.value }
                        : { ...settings, whisperCliPath: e.target.value }
                    )
                  }
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Minimum Call Duration Filter (seconds)
                </label>
                <input
                  type="number"
                  min={0}
                  value={settings.minCallDurationSec}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      minCallDurationSec: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                  Default GST Tax Rate (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={28}
                  value={settings.defaultTaxRate}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultTaxRate: Number(e.target.value) || 0,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-4 pt-1 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.requireConsent}
                  onChange={(e) =>
                    setSettings({ ...settings, requireConsent: e.target.checked })
                  }
                  className="accent-black"
                />
                Require recording consent confirmation on uploads
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.encryptAudioAtRest}
                  onChange={(e) =>
                    setSettings({ ...settings, encryptAudioAtRest: e.target.checked })
                  }
                  className="accent-black"
                />
                Encrypt newly uploaded audio files (AES-256-GCM)
              </label>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--cs-border)] p-5 space-y-4">
            <h2 className="text-base font-semibold">Company Profile (PDF Quotations)</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                value={settings.companyName}
                onChange={(e) => setSettings({ ...settings, companyName: e.target.value })}
                placeholder="Company Legal Name"
                className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
              />
              <input
                value={settings.companyGstin}
                onChange={(e) => setSettings({ ...settings, companyGstin: e.target.value })}
                placeholder="Company GSTIN"
                className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums uppercase"
              />
              <input
                value={settings.companyPhone}
                onChange={(e) => setSettings({ ...settings, companyPhone: e.target.value })}
                placeholder="Sales Desk Phone"
                className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm tabular-nums"
              />
              <input
                value={settings.companyAddress}
                onChange={(e) => setSettings({ ...settings, companyAddress: e.target.value })}
                placeholder="Registered Address"
                className="rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
              />
            </div>
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={savingSettings}
              className="rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-5 py-2 text-sm font-semibold hover:opacity-90 disabled:opacity-50"
            >
              {savingSettings ? "Saving..." : "Save Configuration"}
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: ANALYTICS */}
      {tab === "analytics" && <AnalyticsPanel />}

      {/* TAB 4: TEAM & ROLES */}
      {tab === "team" && (
        <div className="space-y-6 max-w-4xl">
          <form
            onSubmit={handleInvite}
            className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                Invite Team Member (Email)
              </label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="rep@company.in"
                className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="w-full sm:w-44">
              <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                Role
              </label>
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(
                    e.target.value as "ADMIN" | "MANAGER" | "SALESPERSON"
                  )
                }
                className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
              >
                <option value="SALESPERSON">Salesperson</option>
                <option value="MANAGER">Manager</option>
                <option value="ADMIN">Admin</option>
              </select>
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-sm font-semibold"
            >
              <Plus className="w-4 h-4" />
              Generate Invite
            </button>
          </form>

          {createdInviteUrl && (
            <div className="rounded-xl border border-[#05944f]/30 bg-[var(--cs-emerald-bg)]/60 p-4 flex items-center justify-between gap-3 text-xs">
              <span className="truncate font-mono">{createdInviteUrl}</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdInviteUrl);
                  toast("Invite URL copied");
                }}
                className="rounded-md bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-3 py-1.5 font-semibold shrink-0"
              >
                Copy Link
              </button>
            </div>
          )}

          <div className="rounded-xl border border-[var(--cs-border)] overflow-x-auto">
            <table className="w-full text-left text-[13px] min-w-[560px]">
              <thead>
                <tr className="bg-[var(--cs-surface)]/70 border-b border-[var(--cs-border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--cs-muted)]">
                  <th className="py-2.5 px-4">Member</th>
                  <th className="py-2.5 px-4">Role</th>
                  <th className="py-2.5 px-4 text-right">Calls</th>
                  <th className="py-2.5 px-4 text-right">Quotes</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cs-border)]">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium">{m.name}</div>
                      <div className="text-xs text-[var(--cs-muted)]">{m.email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <StatusPill
                        label={m.role}
                        tone={m.role === "ADMIN" ? "emerald" : "neutral"}
                      />
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {m._count?.assignedCalls ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {m._count?.ownedQuotes ?? 0}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <StatusPill
                        label={m.active ? "ACTIVE" : "DISABLED"}
                        tone={m.active ? "emerald" : "crimson"}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {invites.length > 0 && (
            <div className="text-xs text-[var(--cs-muted)]">
              {invites.length} pending invitation(s) awaiting acceptance.
            </div>
          )}
        </div>
      )}

      {/* TAB 5: ANDROID DEVICES */}
      {tab === "devices" && (
        <div className="space-y-6 max-w-4xl">
          {/* Global Android API Key */}
          {settings && (
            <div className="rounded-xl border border-[var(--cs-border)] p-5 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h2 className="text-base font-semibold">Global Android API Key</h2>
                  <p className="text-xs text-[var(--cs-muted)]">
                    Pass in the <code className="font-mono">x-api-key</code> header for quick integration tests, or register per-device tokens below.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSettings({ regenerateApiKey: true })}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--cs-border)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--cs-surface)]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Rotate Key
                </button>
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-[var(--cs-surface)] border border-[var(--cs-border)] px-3 py-2 text-xs font-mono truncate">
                  {showApiKey
                    ? settings.apiKey || "(restricted)"
                    : `${settings.apiKeyPrefix}••••••••••••••••••••`}
                </code>
                <button
                  type="button"
                  onClick={() => setShowApiKey((v) => !v)}
                  className="p-2 rounded-lg border border-[var(--cs-border)] hover:bg-[var(--cs-surface)]"
                  aria-label="Reveal API key"
                >
                  {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(settings.apiKey || "");
                    setCopiedKey(true);
                    toast("API key copied");
                    setTimeout(() => setCopiedKey(false), 1600);
                  }}
                  className="p-2 rounded-lg border border-[var(--cs-border)] hover:bg-[var(--cs-surface)]"
                  aria-label="Copy API key"
                >
                  {copiedKey ? (
                    <Check className="w-4 h-4 text-[#05944f]" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Register Device */}
          <form
            onSubmit={handleRegisterDevice}
            className="rounded-xl border border-[var(--cs-border)] bg-[var(--cs-surface)] p-5 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
          >
            <div className="flex-1">
              <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                Device Label
              </label>
              <input
                required
                value={newDeviceName}
                onChange={(e) => setNewDeviceName(e.target.value)}
                placeholder="e.g., Field Rep Redmi Note 13"
                className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm"
              />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-medium text-[var(--cs-muted)] mb-1">
                Unique Device ID
              </label>
              <input
                required
                value={newDeviceId}
                onChange={(e) => setNewDeviceId(e.target.value)}
                placeholder="e.g., android-redmi-sales02"
                className="w-full rounded-lg border border-[var(--cs-border)] bg-[var(--cs-bg)] px-3 py-2 text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-sm font-semibold"
            >
              Register Device
            </button>
          </form>

          {createdDeviceToken && (
            <div className="rounded-xl border border-[#f59e0b]/40 bg-[var(--cs-amber-bg)]/50 p-4 space-y-2 text-xs">
              <div className="font-semibold">
                Save this device token now — it is hashed and won&apos;t be shown again:
              </div>
              <div className="flex items-center gap-2">
                <code className="flex-1 bg-[var(--cs-bg)] border border-[var(--cs-border)] rounded px-2.5 py-1.5 font-mono truncate">
                  {createdDeviceToken}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(createdDeviceToken);
                    toast("Device token copied");
                  }}
                  className="rounded bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-3 py-1.5 font-semibold"
                >
                  Copy
                </button>
              </div>
            </div>
          )}

          {/* Registered Devices Table */}
          <div className="rounded-xl border border-[var(--cs-border)] divide-y divide-[var(--cs-border)]">
            {devices.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm">{d.name}</span>
                    <StatusPill
                      label={d.status}
                      tone={d.status === "ACTIVE" ? "emerald" : "crimson"}
                    />
                  </div>
                  <div className="mt-1 text-xs text-[var(--cs-muted)] tabular-nums">
                    ID: <span className="font-mono">{d.deviceIdentifier}</span> · Prefix:{" "}
                    <span className="font-mono">{d.keyPrefix}...</span> · {d.callCount} calls synced ·{" "}
                    {d.lastSyncAt ? `Last sync ${formatDateTime(d.lastSyncAt)}` : "Never synced"}
                  </div>
                </div>
                {d.status === "ACTIVE" && (
                  <button
                    type="button"
                    onClick={() => handleRevokeDevice(d.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--cs-border)] px-3 py-1.5 text-xs font-medium text-[#c61700] hover:bg-[var(--cs-crimson-bg)]"
                  >
                    <Ban className="w-3.5 h-3.5" />
                    Revoke
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Copyable cURL */}
          <div className="rounded-xl bg-[#141414] text-white p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-white/70">
              <span>Android Integration Test (v1 REST API)</span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(sampleCurl);
                  toast("cURL snippet copied");
                }}
                className="text-white font-semibold hover:underline"
              >
                Copy cURL
              </button>
            </div>
            <pre className="text-[11px] font-mono overflow-x-auto whitespace-pre-wrap text-white/90 leading-relaxed">
              {sampleCurl}
            </pre>
          </div>
        </div>
      )}

      {/* TAB 6: BACKUPS & AUDIT */}
      {tab === "security" && (
        <div className="space-y-6 max-w-4xl">
          {settings && !settings.strongEncryptionConfigured && (
            <div className="rounded-xl border border-[#f59e0b]/40 bg-[var(--cs-amber-bg)]/50 p-4 flex items-start gap-2.5 text-xs">
              <AlertTriangle className="w-4 h-4 text-[#b46906] shrink-0 mt-0.5" />
              <span>
                Using local dev fallback encryption key. Set a 64-char hex{" "}
                <code className="font-mono">CALLSYNC_ENCRYPTION_KEY</code> in{" "}
                <code className="font-mono">.env</code> before deploying to production.
              </span>
            </div>
          )}

          {/* Backups */}
          <section className="rounded-xl border border-[var(--cs-border)] p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Database className="w-4 h-4" />
                  Database Backups ({settings?.dbProvider || "SQLite"})
                </h2>
                <p className="text-xs text-[var(--cs-muted)] mt-0.5">
                  SHA-256 checksum verified snapshots with automatic pre-restore safety copies.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateBackup}
                className="rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] px-4 py-2 text-xs font-semibold"
              >
                Create Backup Now
              </button>
            </div>

            {backups.length === 0 ? (
              <p className="text-xs text-[var(--cs-muted)]">No backups created yet.</p>
            ) : (
              <div className="divide-y divide-[var(--cs-border)] border border-[var(--cs-border)] rounded-lg">
                {backups.map((b) => (
                  <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-medium truncate">{b.filename}</div>
                      <div className="text-[var(--cs-muted)] tabular-nums">
                        {(b.sizeBytes / 1024).toFixed(1)} KB · {formatDateTime(b.createdAt)} · SHA-256:{" "}
                        {b.checksumSha256.slice(0, 10)}...
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreBackup(b.id)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--cs-border)] px-2.5 py-1.5 font-medium hover:bg-[var(--cs-surface)] shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* AI Manual Corrections */}
          <section className="rounded-xl border border-[var(--cs-border)] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--cs-border)]">
              <h2 className="text-sm font-semibold">
                AI Improvement — Saved Human Corrections ({corrections.length})
              </h2>
            </div>
            <table className="w-full text-left text-xs min-w-[520px]">
              <thead>
                <tr className="bg-[var(--cs-surface)]/70 border-b border-[var(--cs-border)] uppercase text-[10.5px] text-[var(--cs-muted)]">
                  <th className="py-2 px-4">Field</th>
                  <th className="py-2 px-4">AI Output</th>
                  <th className="py-2 px-4">Corrected</th>
                  <th className="py-2 px-4">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cs-border)] tabular-nums">
                {corrections.slice(0, 15).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 px-4 font-mono">{c.fieldName}</td>
                    <td className="py-2.5 px-4 text-[var(--cs-muted)] line-through">
                      {c.aiValue || "—"}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-[#057a42] dark:text-[#34d389]">
                      {c.correctedValue || "—"}
                    </td>
                    <td className="py-2.5 px-4 text-[var(--cs-muted)]">
                      {c.user?.name || "System"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          {/* Security Audit Logs */}
          <section className="rounded-xl border border-[var(--cs-border)] overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-[var(--cs-border)]">
              <h2 className="text-sm font-semibold">Security &amp; Activity Audit Log</h2>
            </div>
            <table className="w-full text-left text-xs min-w-[520px]">
              <thead>
                <tr className="bg-[var(--cs-surface)]/70 border-b border-[var(--cs-border)] uppercase text-[10.5px] text-[var(--cs-muted)]">
                  <th className="py-2 px-4">Timestamp</th>
                  <th className="py-2 px-4">Action</th>
                  <th className="py-2 px-4">Actor</th>
                  <th className="py-2 px-4">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--cs-border)] tabular-nums">
                {auditLogs.slice(0, 20).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 text-[var(--cs-muted)] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-4 font-mono font-semibold">{log.action}</td>
                    <td className="py-2.5 px-4">{log.actorLabel}</td>
                    <td className="py-2.5 px-4 text-[var(--cs-muted)]">
                      {log.entityType} {log.entityId ? `· ${log.entityId.slice(0, 12)}` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      )}
    </AppShell>
  );
}
