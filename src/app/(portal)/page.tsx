import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarPlus,
  HardDrive,
  Paperclip,
  Plus,
  ShieldAlert,
} from "lucide-react";
import { DashboardQuickActions } from "@/components/DashboardQuickActions";
import { EmptyState } from "@/components/EmptyState";
import { GlobalSearch } from "@/components/GlobalSearch";
import { PageHeader } from "@/components/PageHeader";
import { StatusBadge } from "@/components/StatusBadge";
import { WarrantyBadge } from "@/components/WarrantyBadge";
import { WARRANTY_EXPIRING_WINDOW_DAYS } from "@/lib/constants";
import { formatDisplayDate, getTodayIsoDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const today = new Date();
  const startOfMonth = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-01`;
  const todayIso = getTodayIsoDate(today);
  const windowEnd = new Date(today);
  windowEnd.setDate(windowEnd.getDate() + WARRANTY_EXPIRING_WINDOW_DAYS);
  const windowEndIso = getTodayIsoDate(windowEnd);

  const [
    clientsCountRes,
    hardwareCountRes,
    monthCountRes,
    expiringCountRes,
    recentEntriesRes,
  ] = await Promise.all([
    supabase.from("clients").select("*", { count: "exact", head: true }),
    supabase.from("hardware_entries").select("*", { count: "exact", head: true }),
    supabase
      .from("hardware_entries")
      .select("*", { count: "exact", head: true })
      .gte("installed_date", startOfMonth),
    supabase
      .from("hardware_entries")
      .select("*", { count: "exact", head: true })
      .gte("warranty_expiry", todayIso)
      .lte("warranty_expiry", windowEndIso),
    supabase
      .from("hardware_entries")
      .select(
        "id, title, quantity, brand, installed_date, warranty_expiry, status, installed_by, client:clients(id, name, city), category:categories(id, name), hardware_attachments(id)"
      )
      .order("installed_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  const queryError =
    clientsCountRes.error ||
    hardwareCountRes.error ||
    monthCountRes.error ||
    expiringCountRes.error ||
    recentEntriesRes.error;

  const totalClients = clientsCountRes.count ?? 0;
  const totalHardware = hardwareCountRes.count ?? 0;
  const addedThisMonth = monthCountRes.count ?? 0;
  const warrantiesExpiring = expiringCountRes.count ?? 0;

  const recentEntries = ((recentEntriesRes.data ?? []) as unknown[]).map((raw) => {
    const item = raw as {
      id: string;
      title: string;
      quantity: number;
      brand: string | null;
      installed_date: string;
      warranty_expiry: string | null;
      status: string;
      installed_by: string | null;
      client: { id: string; name: string; city: string | null } | { id: string; name: string; city: string | null }[] | null;
      category: { id: string; name: string } | { id: string; name: string }[] | null;
      hardware_attachments: { id: string }[] | null;
    };
    return {
      ...item,
      client: Array.isArray(item.client) ? item.client[0] ?? null : item.client,
      category: Array.isArray(item.category) ? item.category[0] ?? null : item.category,
      attachmentCount: item.hardware_attachments?.length ?? 0,
    };
  });

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="Track hardware supplied and installed for every Orbis Infosys client."
        actions={<DashboardQuickActions userEmail={user?.email ?? null} />}
      />

      {queryError && (
        <div className="mb-6 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Could not load dashboard data: {queryError.message}. Make sure{" "}
          <code className="font-mono text-xs">supabase/schema.sql</code> has been run in your Supabase project.
        </div>
      )}

      {/* Search */}
      <div className="mb-6">
        <GlobalSearch />
      </div>

      {/* Stat Cards */}
      <section className="mb-8 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          href="/clients"
          label="Total Clients"
          value={totalClients}
          icon={<Building2 className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware"
          label="Hardware Records"
          value={totalHardware}
          icon={<HardDrive className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware"
          label="Added This Month"
          value={addedThisMonth}
          icon={<CalendarPlus className="h-4 w-4 text-neutral-600" />}
        />
        <StatCard
          href="/hardware?warranty=expiring"
          label="Expiring (60 Days)"
          value={warrantiesExpiring}
          icon={
            <ShieldAlert
              className={`h-4 w-4 ${warrantiesExpiring > 0 ? "text-amber-600" : "text-neutral-600"}`}
            />
          }
          highlight={warrantiesExpiring > 0}
        />
      </section>

      {/* Recent Installations */}
      <section>
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-neutral-950">
            Recent Hardware Additions
          </h2>
          {recentEntries.length > 0 && (
            <Link
              href="/hardware"
              className="inline-flex items-center gap-1 text-sm font-medium text-neutral-600 transition hover:text-neutral-950"
            >
              View all
              <ArrowRight className="h-4 w-4" />
            </Link>
          )}
        </div>

        {recentEntries.length === 0 ? (
          <EmptyState
            icon={<HardDrive className="h-5 w-5" />}
            title="No hardware records yet"
            description="Add a client company and log your first CCTV, networking, computer, or IT installation to see it here."
            action={
              <Link
                href="/hardware/new"
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
              >
                <Plus className="h-4 w-4" />
                Add First Hardware Record
              </Link>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white">
            <ul className="divide-y divide-neutral-200">
              {recentEntries.map((entry) => (
                <li key={entry.id}>
                  <Link
                    href={`/hardware/${entry.id}`}
                    className="flex flex-col gap-2.5 px-4 py-3.5 transition hover:bg-neutral-50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-neutral-950">
                          {entry.title}
                        </p>
                        <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-medium text-neutral-700">
                          Qty {entry.quantity}
                        </span>
                      </div>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600">
                        {entry.client && (
                          <span className="font-medium text-neutral-900">
                            {entry.client.name}
                          </span>
                        )}
                        {entry.category && <span>· {entry.category.name}</span>}
                        {entry.brand && <span>· {entry.brand}</span>}
                        <span>· {formatDisplayDate(entry.installed_date)}</span>
                        {entry.installed_by && <span>· by {entry.installed_by}</span>}
                        {entry.attachmentCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 text-neutral-500">
                            · <Paperclip className="h-3 w-3" /> {entry.attachmentCount}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <WarrantyBadge warrantyExpiry={entry.warranty_expiry} />
                      <StatusBadge status={entry.status} compact />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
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
  value: number;
  icon: React.ReactNode;
  highlight?: boolean;
}) {
  return (
    <Link
      href={href}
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
