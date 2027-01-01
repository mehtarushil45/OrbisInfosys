"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HardDrive, Paperclip, Plus, Search, X } from "lucide-react";
import { formatDisplayDate, formatInr, getTodayIsoDate, getWarrantyState } from "@/lib/format";
import type { Category, Client, HardwareEntry, TeamMember } from "@/lib/types";
import { EmptyState } from "./EmptyState";
import { HardwareFormModal } from "./HardwareFormModal";
import { PageHeader } from "./PageHeader";
import { WarrantyBadge } from "./WarrantyBadge";

interface AllHardwareClientProps {
  entries: HardwareEntry[];
  clients: Pick<Client, "id" | "name" | "city">[];
  categories: Category[];
  teamMembers: TeamMember[];
  userEmail: string | null;
  loading: boolean;
  initialWarrantyFilter?: string;
  initialDateFilter?: "all" | "today";
  errorMessage?: string | null;
  onClientCreated: (client: Client) => void;
  onHardwareSaved: () => void;
}

export function AllHardwareClient({
  entries,
  clients,
  categories,
  teamMembers,
  userEmail,
  loading,
  initialWarrantyFilter = "all",
  initialDateFilter = "all",
  errorMessage,
  onClientCreated,
  onHardwareSaved,
}: AllHardwareClientProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [warrantyFilter, setWarrantyFilter] = useState(initialWarrantyFilter);
  const [dateFilter, setDateFilter] = useState<"all" | "today">(initialDateFilter);
  const [techFilter, setTechFilter] = useState("all");
  const [addOpen, setAddOpen] = useState(false);

  const techOptions = useMemo(() => {
    const names = new Set<string>();
    for (const member of teamMembers) names.add(member.name);
    for (const entry of entries) {
      if (entry.installed_by) names.add(entry.installed_by);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [teamMembers, entries]);

  const otherCategoryId = useMemo(
    () => categories.find((cat) => cat.name.trim().toLowerCase() === "other")?.id ?? null,
    [categories]
  );

  const hasUncategorized = useMemo(
    () => entries.some((entry) => !entry.category_id),
    [entries]
  );

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const todayIso = getTodayIsoDate();
    return entries.filter((entry) => {
      if (dateFilter === "today" && entry.installed_date !== todayIso) return false;
      if (categoryFilter === "uncategorized" && entry.category_id) return false;
      if (categoryFilter !== "all" && categoryFilter !== "uncategorized") {
        const matchesOtherFallback =
          categoryFilter === otherCategoryId && !entry.category_id;
        if (entry.category_id !== categoryFilter && !matchesOtherFallback) {
          return false;
        }
      }
      if (techFilter !== "all" && entry.installed_by !== techFilter) return false;
      if (warrantyFilter !== "all") {
        const w = getWarrantyState(entry.warranty_expiry);
        if (warrantyFilter === "expiring" && w.kind !== "expiring") return false;
        if (warrantyFilter === "expired" && w.kind !== "expired") return false;
        if (warrantyFilter === "active" && w.kind !== "active" && w.kind !== "expiring") {
          return false;
        }
      }
      if (query) {
        const haystack = [
          entry.title,
          entry.brand,
          entry.model,
          entry.serial_numbers,
          entry.invoice_number,
          entry.notes,
          entry.installed_by,
          entry.client?.name,
          entry.category?.name,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [entries, search, categoryFilter, warrantyFilter, dateFilter, techFilter, otherCategoryId]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "all" ||
    warrantyFilter !== "all" ||
    dateFilter !== "all" ||
    techFilter !== "all";

  function clearFilters() {
    setSearch("");
    setCategoryFilter("all");
    setWarrantyFilter("all");
    setDateFilter("all");
    setTechFilter("all");
  }

  return (
    <div>
      <PageHeader
        title="Hardware"
        actions={
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#06323B] to-[#0B5563] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(6,50,59,0.20)] transition hover:opacity-95 sm:h-10"
          >
            <Plus className="h-4 w-4" />
            Add Hardware
          </button>
        }
      />

      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </div>
      )}

      {!loading && entries.length > 0 && (
        <section className="mb-5 rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 sm:p-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, client, brand, serial..."
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white pr-9 pl-9 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              {!otherCategoryId && hasUncategorized && (
                <option value="uncategorized">Other</option>
              )}
            </select>

            <select
              aria-label="Filter by warranty"
              value={warrantyFilter}
              onChange={(e) => setWarrantyFilter(e.target.value)}
              className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
            >
              <option value="all">All Warranty</option>
              <option value="expiring">Expiring Soon</option>
              <option value="expired">Expired</option>
              <option value="active">Valid</option>
            </select>
          </div>

          {(techOptions.length > 0 || dateFilter === "today" || hasActiveFilters) && (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {dateFilter === "today" && (
                  <button
                    type="button"
                    onClick={() => setDateFilter("all")}
                    className="inline-flex h-8 items-center gap-1 rounded-full bg-neutral-950 px-3 text-xs font-medium text-white"
                  >
                    Today
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {techOptions.length > 0 && (
                  <select
                    aria-label="Filter by team member"
                    value={techFilter}
                    onChange={(e) => setTechFilter(e.target.value)}
                    className="h-9 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none"
                  >
                    <option value="all">All Members</option>
                    {techOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="text-xs font-semibold text-neutral-700 underline underline-offset-2 hover:text-neutral-950"
                >
                  Clear filters
                </button>
              )}
            </div>
          )}
        </section>
      )}

      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-2 rounded-xl border border-neutral-200 bg-white p-4">
              <div className="h-4 w-3/4 rounded bg-neutral-200" />
              <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
            </div>
          ))}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={<HardDrive className="h-5 w-5" />}
          title="No hardware yet"
          description="Add your first hardware item."
          action={
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add Hardware
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No match"
          description="Try clearing your filters."
          action={
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              Clear Filters
            </button>
          }
        />
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-xl border border-neutral-200 bg-white lg:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-neutral-50 text-xs font-semibold uppercase tracking-wide text-neutral-600">
                  <tr>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3">Client</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3 text-center">Qty</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Warranty</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {filtered.map((item) => {
                    const fileCount = item.hardware_attachments?.length ?? 0;
                    return (
                      <tr key={item.id} className="transition hover:bg-neutral-50">
                        <td className="max-w-75 px-4 py-3.5 align-top">
                          <Link
                            href={`/hardware/${item.id}`}
                            prefetch
                            className="block font-semibold text-neutral-950 hover:underline"
                          >
                            {item.title}
                          </Link>
                          <p className="mt-0.5 truncate text-xs text-neutral-500">
                            {[
                              item.brand,
                              item.model,
                              item.amount_inr !== null && item.amount_inr !== undefined
                                ? formatInr(item.amount_inr)
                                : null,
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </p>
                          {fileCount > 0 && (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] text-neutral-500">
                              <Paperclip className="h-3 w-3" /> {fileCount}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          {item.client ? (
                            <Link
                              href={`/clients/${item.client.id}`}
                              prefetch
                              className="font-medium text-neutral-900 hover:underline"
                            >
                              {item.client.name}
                            </Link>
                          ) : (
                            "—"
                          )}
                          {item.client?.city && (
                            <p className="text-xs text-neutral-500">{item.client.city}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-neutral-700">
                          {item.category?.name ?? "—"}
                        </td>
                        <td className="px-4 py-3.5 text-center align-top font-medium text-neutral-950">
                          {item.quantity}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-neutral-700 whitespace-nowrap">
                          <p>{formatDisplayDate(item.installed_date)}</p>
                          {item.installed_by && (
                            <p className="text-neutral-500">{item.installed_by}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <WarrantyBadge warrantyExpiry={item.warranty_expiry} showWhenNone />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile & Tablet Cards */}
          <div className="space-y-3 lg:hidden">
            {filtered.map((item) => (
              <Link
                key={item.id}
                href={`/hardware/${item.id}`}
                prefetch
                className="block rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 transition active:scale-[0.99] hover:shadow-[0_6px_20px_rgba(6,50,59,0.09)] hover:ring-[#0B5563]/25"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-neutral-950">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs font-medium text-neutral-700">
                      {item.client?.name ?? "—"}
                      {item.category ? ` · ${item.category.name}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-800">
                    ×{item.quantity}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-500">
                  {[item.brand, formatDisplayDate(item.installed_date), item.installed_by]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {(item.warranty_expiry || (item.hardware_attachments?.length ?? 0) > 0) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <WarrantyBadge warrantyExpiry={item.warranty_expiry} />
                    {(item.hardware_attachments?.length ?? 0) > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-600">
                        <Paperclip className="h-3 w-3" />
                        {item.hardware_attachments?.length}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            ))}
          </div>
        </>
      )}

      <HardwareFormModal
        open={addOpen}
        clients={clients}
        categories={categories}
        teamMembers={teamMembers}
        userEmail={userEmail}
        onClose={() => setAddOpen(false)}
        onClientCreated={onClientCreated}
        onSaved={() => {
          setAddOpen(false);
          onHardwareSaved();
        }}
      />
    </div>
  );
}
