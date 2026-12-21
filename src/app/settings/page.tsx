import React, { Suspense } from "react";
import { SettingsStudio } from "@/components/SettingsStudio";

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[var(--cs-bg)] text-sm text-[var(--cs-muted)]">
          Loading settings...
        </div>
      }
    >
      <SettingsStudio />
    </Suspense>
  );
}
