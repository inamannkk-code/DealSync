"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  FileText,
  Users,
  SlidersHorizontal,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  PhoneCall,
} from "lucide-react";
import { useTheme } from "./ThemeProvider";

interface CurrentUser {
  id: string;
  name: string;
  email: string;
  role: string;
  isImpliedLocalDemo?: boolean;
}

const NAV_ITEMS = [
  { href: "/", label: "Live Feed", icon: Activity },
  { href: "/quotes", label: "Quotes & Orders", icon: FileText },
  { href: "/leads", label: "Leads", icon: Users },
  { href: "/settings", label: "Test Upload & Settings", icon: SlidersHorizontal },
];

export function AppShell({
  children,
  aiMode,
}: {
  children: React.ReactNode;
  aiMode?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<CurrentUser | null>(null);

  useEffect(() => {
    fetch("/api/v1/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user) setUser(data.user);
      })
      .catch(() => {});
  }, []);

  const handleLogout = async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    router.push("/login");
  };

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between px-3 py-5">
      <div>
        {/* Wordmark */}
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 px-2.5 mb-8"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]">
            <PhoneCall className="w-4 h-4" strokeWidth={1.75} />
          </div>
          <div className="leading-tight">
            <div className="text-[15px] font-bold tracking-tight">CallSync</div>
            <div className="text-[10px] font-medium text-[var(--cs-muted)] uppercase tracking-wider">
              B2B Sales CRM
            </div>
          </div>
        </Link>

        {/* Exactly 4 clean primary nav items */}
        <nav className="flex flex-col gap-1" aria-label="Main navigation">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active =
              href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13.5px] font-medium transition-colors ${
                  active
                    ? "bg-[var(--cs-surface)] text-[var(--cs-ink)]"
                    : "text-[var(--cs-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-surface)]/60"
                }`}
              >
                <Icon
                  className="w-[18px] h-[18px] shrink-0"
                  strokeWidth={active ? 2 : 1.5}
                />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Subtle footer utility controls */}
      <div className="flex flex-col gap-2 pt-4 border-t border-[var(--cs-border)]">
        {aiMode === "DEMO_MOCK" && (
          <Link
            href="/settings?tab=ai"
            className="mx-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold pill-amber flex items-center justify-between"
            title="AI is currently running in isolated Demo Mock Mode"
          >
            <span>Demo Mock AI</span>
            <span className="opacity-70">Configure</span>
          </Link>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          id="theme-toggle"
          className="flex items-center justify-between rounded-lg px-3 py-2 text-[13px] font-medium text-[var(--cs-muted)] hover:text-[var(--cs-ink)] hover:bg-[var(--cs-surface)] transition-colors"
          aria-label="Toggle light or dark mode"
        >
          <span className="flex items-center gap-2.5">
            {theme === "light" ? (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            )}
            <span>{theme === "light" ? "Dark Mode" : "Light Mode"}</span>
          </span>
        </button>

        {user && (
          <div className="flex items-center gap-2.5 rounded-lg px-3 py-2 bg-[var(--cs-surface)]">
            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)] text-[11px] font-semibold">
              {user.name
                .split(" ")
                .map((p) => p[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="flex-1 min-w-0 leading-tight">
              <div className="text-[12px] font-semibold truncate">{user.name}</div>
              <div className="text-[10px] text-[var(--cs-muted)] uppercase tracking-wide">
                {user.role}
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-[var(--cs-muted)] hover:text-[var(--cs-ink)] transition-colors"
              title="Sign out / Switch account"
              aria-label="Sign out"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--cs-bg)] text-[var(--cs-ink)]">
      {/* Desktop Slim Fixed Sidebar */}
      <aside className="hidden lg:flex w-[240px] shrink-0 flex-col border-r border-[var(--cs-border)] bg-[var(--cs-bg)] sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Top Bar */}
      <div className="lg:hidden fixed top-0 inset-x-0 z-30 h-14 border-b border-[var(--cs-border)] bg-[var(--cs-bg)]/95 backdrop-blur px-4 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--cs-ink)] text-[var(--cs-ink-inverse)]">
            <PhoneCall className="w-3.5 h-3.5" strokeWidth={1.75} />
          </div>
          <span className="text-sm font-bold tracking-tight">CallSync</span>
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-lg text-[var(--cs-muted)] hover:text-[var(--cs-ink)]"
            aria-label="Toggle theme"
          >
            {theme === "light" ? (
              <Moon className="w-4 h-4" strokeWidth={1.5} />
            ) : (
              <Sun className="w-4 h-4" strokeWidth={1.5} />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="p-2 rounded-lg text-[var(--cs-ink)]"
            aria-label="Open navigation menu"
          >
            <Menu className="w-5 h-5" strokeWidth={1.5} />
          </button>
        </div>
      </div>

      {/* Mobile Slide-Out Drawer */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-[260px] max-w-[82vw] h-full bg-[var(--cs-bg)] border-r border-[var(--cs-border)] z-10">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-4 right-4 p-1.5 rounded-lg text-[var(--cs-muted)] hover:text-[var(--cs-ink)]"
              aria-label="Close navigation menu"
            >
              <X className="w-4 h-4" strokeWidth={1.5} />
            </button>
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 pt-14 lg:pt-0">
        <div className="mx-auto w-full max-w-[1200px] px-4 sm:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
