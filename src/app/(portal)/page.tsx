"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  CalendarPlus,
  HardDrive,
  Paperclip,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { ClientFormModal } from "@/components/ClientFormModal";
import { EmptyState } from "@/components/EmptyState";
import { GlobalSearch } from "@/components/GlobalSearch";
import { PageHeader } from "@/components/PageHeader";
import { WarrantyBadge } from "@/components/WarrantyBadge";
import { formatDisplayDate, getWarrantyState } from "@/lib/format";
import { usePortal } from "@/lib/portal-store";
import { useRouter } from "next/navigation";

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
    const monthPrefix = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
    let addedThisMonth = 0;
    let expiringSoon = 0;

    for (const item of hardware) {
      if (item.installed_date?.startsWith(monthPrefix)) {
        addedThisMonth += 1;
      }
      if (getWarrantyState(item.warranty_expiry, today).kind === "expiring") {
        expiringSoon += 1;
      }
    }

    return {
      totalClients: clients.length,
      totalHardware: hardware.length,
      addedThisMonth,
      expiringSoon,
    };
  }, [clients.length, hardware]);

  const recentEntries = useMemo(() => hardware.slice(0, 8), [hardware]);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        actions={
          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
            <button
              type="button"
              onClick={() => setClientModalOpen(true)}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 sm:h-10 sm:rounded-lg"
            >
              <Building2 className="h-4 w-4 shrink-0" />
              Add Client
            </button>
            <Link
              href="/hardware/new"
              prefetch
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 sm:h-10 sm:rounded-lg"
            >
              <Plus className="h-4 w-4 shrink-0" />
              Add Hardware
            </Link>
          </div>
        }
      />

      {error && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="mb-5">
        <GlobalSearch />
      </div>

      {/* Stat Cards */}
      <section className="mb-7 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          href="/clients"
          label="Clients"
          value={loading ? "—" : stats.totalClients}
          icon={<Building2 className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware"
          label="Hardware"
          value={loading ? "—" : stats.totalHardware}
          icon={<HardDrive className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware"
          label="This Month"
          value={loading ? "—" : stats.addedThisMonth}
          icon={<CalendarPlus className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware?warranty=expiring"
          label="Warranty Soon"
          value={loading ? "—" : stats.expiringSoon}
          icon={
            <ShieldAlert
              className={`h-4 w-4 ${stats.expiringSoon > 0 ? "text-amber-600" : "text-neutral-600"}`}
            />
          }
          highlight={stats.expiringSoon > 0}
        />
      </section>

      {/* Recent */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-neutral-950">Recent</h2>
          {recentEntries.length > 0 && (
            <Link
              href="/hardware"
              prefetch
              className="inline-flex items-center gap-1 text-sm font-medium text-neutral-600 hover:text-neutral-950"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {loading ? (
          <div className="divide-y divide-neutral-200 rounded-xl border border-neutral-200 bg-white animate-pulse">
            {[1, 2, 3].map((i) => (
              <div key={i} className="space-y-2 p-4">
                <div className="h-4 w-2/3 rounded bg-neutral-200" />
                <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
              </div>
            ))}
          </div>
        ) : recentEntries.length === 0 ? (
          <EmptyState
            icon={<HardDrive className="h-5 w-5" />}
            title="No hardware yet"
            description="Add a client and upload your first item."
            action={
              <Link
                href="/hardware/new"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800"
              >
                <Plus className="h-4 w-4" />
                Add Hardware
              </Link>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <ul className="divide-y divide-neutral-200">
              {recentEntries.map((entry) => {
                const fileCount = entry.hardware_attachments?.length ?? 0;
                return (
                  <li key={entry.id}>
                    <Link
                      href={`/hardware/${entry.id}`}
                      prefetch
                      className="flex flex-col gap-2 px-4 py-3.5 transition hover:bg-neutral-50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-neutral-950">
                            {entry.title}
                          </p>
                          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-medium text-neutral-700">
                            ×{entry.quantity}
                          </span>
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600">
                          {entry.client && (
                            <span className="font-medium text-neutral-900">
                              {entry.client.name}
                            </span>
                          )}
                          {entry.category && <span>· {entry.category.name}</span>}
                          <span>· {formatDisplayDate(entry.installed_date)}</span>
                          {entry.installed_by && <span>· {entry.installed_by}</span>}
                          {fileCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 text-neutral-500">
                              · <Paperclip className="h-3 w-3" /> {fileCount}
                            </span>
                          )}
                        </p>
                      </div>
                      <WarrantyBadge warrantyExpiry={entry.warranty_expiry} />
                    </Link>
                  </li>
                );
              })}
            </ul>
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

function StatCard({
  href,
  label,
  value,
  icon,
  highlight = false,
}: {
  href: string;
  label: string;
  value: number | string;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
      prefetch
      className={`rounded-xl border bg-white p-4 transition hover:border-neutral-400 sm:p-5 ${
        highlight ? "border-amber-300" : "border-neutral-200"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-neutral-600 sm:text-sm">
          {label}
        </span>
        <span className="shrink-0">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-bold tracking-tight text-neutral-950 sm:text-3xl">
        {value}
      </p>
    </Link>
  );
}
