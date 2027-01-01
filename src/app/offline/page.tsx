"use client";

import { RefreshCw, WifiOff } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#F2F6F7] px-5 py-10 text-neutral-950">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-7 text-center shadow-[0_8px_28px_rgba(6,50,59,0.08)]">
        <div className="mb-6 flex justify-center">
          <BrandLogo size="md" />
        </div>

        <span className="mx-auto mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B5563]/10 text-[#0B5563]">
          <WifiOff className="h-6 w-6" />
        </span>

        <h1 className="text-xl font-bold tracking-tight text-[#0A1417]">
          You&apos;re offline
        </h1>
        <p className="mt-2 text-sm text-neutral-600">
          Check your internet connection and try again.
        </p>

        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#06323B] to-[#0B5563] px-5 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(6,50,59,0.20)] transition active:scale-[0.98] hover:opacity-95"
        >
          <RefreshCw className="h-4 w-4" />
          Retry
        </button>
      </div>
    </main>
  );
}
