"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarCheck2,
  CalendarPlus,
  Camera,
  HardDrive,
  Monitor,
  Paperclip,
  Plus,
  Printer,
  Wifi,
  Zap,
} from "lucide-react";
import { ClientFormModal } from "@/components/ClientFormModal";
import { EmptyState } from "@/components/EmptyState";
import { GlobalSearch } from "@/components/GlobalSearch";
import { WarrantyBadge } from "@/components/WarrantyBadge";
import { formatDisplayDate, getTodayIsoDate } from "@/lib/format";
import { usePortal } from "@/lib/portal-store";

function getCategoryIcon(categoryName?: string | null) {
  const lower = (categoryName ?? "").toLowerCase();
  if (lower.includes("cctv") || lower.includes("security") || lower.includes("camera")) {
    return Camera;
  }
  if (lower.includes("network") || lower.includes("wifi") || lower.includes("router")) {
    return Wifi;
  }
  if (lower.includes("computer") || lower.includes("laptop") || lower.includes("pc")) {
    return Monitor;
  }
  if (lower.includes("printer") || lower.includes("scanner")) {
    return Printer;
  }
  if (lower.includes("ups") || lower.includes("power")) {
    return Zap;
  }
  return HardDrive;
}

export default function DashboardPage() {
  const router = useRouter();
  const { userEmail, clients, hardware, loading, error, refresh, upsertClient } =
    usePortal();
  const [clientModalOpen, setClientModalOpen] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const stats = useMemo(() => {
    const today = new Date();
    const todayIso = getTodayIsoDate(today);
    const monthPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    let addedThisMonth = 0;
    let addedToday = 0;

    for (const item of hardware) {
      if (item.installed_date?.startsWith(monthPrefix)) {
        addedThisMonth += 1;
      }
      if (item.installed_date === todayIso) {
        addedToday += 1;
      }
    }

    return {
      totalClients: clients.length,
      totalHardware: hardware.length,
      addedThisMonth,
      addedToday,
    };
  }, [clients.length, hardware]);

  const recentEntries = useMemo(() => hardware.slice(0, 8), [hardware]);

  return (
    <div className="relative space-y-4 sm:space-y-6">
      {/* Subtle light teal/cyan ambient backdrop for genuine frosted glass contrast */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-linear-to-b from-[#E9F3F5] via-[#F2F6F7] to-[#E8F1F4]"
      >
        <div className="absolute -top-20 -left-16 h-72 w-72 rounded-full bg-[#117A8B]/18 blur-3xl sm:h-96 sm:w-96" />
        <div className="absolute top-40 -right-20 h-64 w-64 rounded-full bg-cyan-200/45 blur-3xl sm:h-96 sm:w-96" />
        <div className="absolute bottom-24 left-1/4 h-64 w-64 rounded-full bg-sky-200/35 blur-3xl sm:h-80 sm:w-80" />
      </div>

      {/* Search (48dp target, 16px mobile input prevents iOS auto-zoom) */}
      <GlobalSearch />

      {/* Dual Primary Actions (48px mobile height on 8pt grid) */}
      <section aria-label="Quick actions" className="grid grid-cols-2 gap-3">
        <Link
          href="/hardware/new"
          prefetch
          className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-linear-to-br from-[#06323B] to-[#0B5563] px-4 text-[15px] font-semibold leading-5 text-white shadow-[0_8px_22px_rgba(6,50,59,0.22)] ring-1 ring-white/15 transition active:scale-[0.98] hover:opacity-95 sm:text-sm"
        >
          <Plus className="h-4.5 w-4.5 shrink-0" />
          <span>Add Hardware</span>
        </Link>
        <button
          type="button"
          onClick={() => setClientModalOpen(true)}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/90 bg-white/80 px-4 text-[15px] font-semibold leading-5 text-[#06323B] shadow-[0_4px_18px_rgba(6,50,59,0.06)] backdrop-blur-xl transition active:scale-[0.98] hover:bg-white sm:text-sm"
        >
          <Building2 className="h-4 w-4 shrink-0 text-[#0B5563]" />
          <span>Add Client</span>
        </button>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm font-medium text-red-800 backdrop-blur-md"
        >
          {error}
        </div>
      )}

      {/* 2x2 Frosted Glass Bento Metrics (4-column on desktop, zero duplication) */}
      <section
        aria-label="Summary"
        className="grid grid-cols-2 gap-3 lg:grid-cols-4"
      >
        <MetricCard
          href="/clients"
          label="Clients"
          value={loading ? "—" : stats.totalClients}
          icon={<Building2 className="h-4 w-4" />}
        />
        <MetricCard
          href="/hardware"
          label="Hardware"
          value={loading ? "—" : stats.totalHardware}
          icon={<HardDrive className="h-4 w-4" />}
          primary
        />
        <MetricCard
          href="/hardware"
          label="This Month"
          value={loading ? "—" : stats.addedThisMonth}
          icon={<CalendarPlus className="h-4 w-4" />}
        />
        <MetricCard
          href="/hardware?date=today"
          label="Today"
          value={loading ? "—" : stats.addedToday}
          icon={<CalendarCheck2 className="h-4 w-4" />}
        />
      </section>

      {/* Recent Entries */}
      <section aria-label="Recent hardware entries" className="space-y-3">
        <div className="flex items-center justify-between px-0.5">
          <h2 className="text-base font-semibold leading-6 tracking-tight text-[#0A1417]">
            Recent
          </h2>
          {recentEntries.length > 0 && (
            <Link
              href="/hardware"
              prefetch
              className="inline-flex min-h-8 items-center rounded-lg px-2 text-[13px] font-semibold leading-4.5 text-[#0B5563] transition hover:bg-white/60 active:scale-95"
            >
              View all
            </Link>
          )}
        </div>

        {loading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="flex items-center gap-3 rounded-2xl border border-white/85 bg-white/70 p-4 backdrop-blur-xl"
              >
                <div className="h-10 w-10 shrink-0 rounded-xl bg-neutral-200/80" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 w-2/3 rounded bg-neutral-200" />
                  <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
                </div>
              </div>
            ))}
          </div>
        ) : recentEntries.length === 0 ? (
          <div className="rounded-2xl border border-white/90 bg-white/78 p-2 shadow-[0_6px_22px_rgba(6,50,59,0.05)] backdrop-blur-xl">
            <EmptyState
              icon={<HardDrive className="h-5 w-5" />}
              title="No hardware yet"
              description="Add a client and log your first item."
              action={
                <Link
                  href="/hardware/new"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#0B5563] px-5 text-sm font-semibold text-white hover:bg-[#06323B]"
                >
                  <Plus className="h-4 w-4" />
                  Add Hardware
                </Link>
              }
            />
          </div>
        ) : (
          <div className="space-y-3">
            {recentEntries.map((entry) => {
              const fileCount = entry.hardware_attachments?.length ?? 0;
              const Icon = getCategoryIcon(entry.category?.name);
              const firstSerial = entry.serial_numbers
                ?.split(/\r?\n/)
                .map((s) => s.trim())
                .find(Boolean);

              return (
                <Link
                  key={entry.id}
                  href={`/hardware/${entry.id}`}
                  prefetch
                  className="block space-y-3 rounded-2xl border border-white/90 bg-white/78 p-4 shadow-[0_4px_20px_rgba(6,50,59,0.05)] backdrop-blur-xl transition active:scale-[0.99] hover:bg-white/92 hover:border-[#0B5563]/20"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0B5563]/10 text-[#0B5563]"
                      >
                        <Icon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[15px] font-semibold leading-5 text-[#0A1417]">
                          {entry.title}
                        </h3>
                        <p className="mt-0.5 truncate text-[13px] leading-4.5 text-[#526368]">
                          {[entry.client?.name, entry.category?.name]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[#0B5563]/10 px-2 py-0.5 text-xs font-semibold leading-4 text-[#06323B] tabular-nums">
                      ×{entry.quantity}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-neutral-200/65 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {firstSerial && (
                        <span className="rounded-md border border-[#DFE7EA] bg-white/85 px-2 py-0.5 font-mono text-xs font-medium leading-4 text-[#0A1417]">
                          {firstSerial}
                        </span>
                      )}
                      <WarrantyBadge warrantyExpiry={entry.warranty_expiry} />
                      {fileCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium leading-4 text-[#526368]">
                          <Paperclip className="h-3.5 w-3.5" />
                          {fileCount}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-medium leading-4 text-[#526368] tabular-nums">
                      {formatDisplayDate(entry.installed_date)}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <ClientFormModal
        open={clientModalOpen}
        userEmail={userEmail || null}
        onClose={() => setClientModalOpen(false)}
        onSaved={(newClient) => {
          upsertClient(newClient);
          setClientModalOpen(false);
          router.push(`/clients/${newClient.id}`);
        }}
      />
    </div>
  );
}

function MetricCard({
  href,
  label,
  value,
  icon,
  primary = false,
}: {
  href: string;
  label: string;
  value: number | string;
  icon: React.ReactNode;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch
      className={
        primary
          ? "flex min-h-24 flex-col justify-between gap-2 rounded-2xl border border-white/20 bg-linear-to-br from-[#06323B] to-[#0B5563] p-4 text-white shadow-[0_10px_26px_rgba(6,50,59,0.20)] backdrop-blur-xl transition active:scale-[0.98] hover:opacity-95"
          : "flex min-h-24 flex-col justify-between gap-2 rounded-2xl border border-white/90 bg-white/75 p-4 text-[#0A1417] shadow-[0_4px_20px_rgba(6,50,59,0.05)] backdrop-blur-xl transition active:scale-[0.98] hover:bg-white/92"
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={
            primary
              ? "text-[13px] font-medium leading-4.5 text-teal-50/90"
              : "text-[13px] font-medium leading-4.5 text-[#526368]"
          }
        >
          {label}
        </span>
        <span
          className={
            primary
              ? "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white"
              : "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0B5563]/10 text-[#0B5563]"
          }
        >
          {icon}
        </span>
      </div>
      <p className="text-[28px] font-bold leading-8 tracking-tight tabular-nums">
        {value}
      </p>
    </Link>
  );
}
