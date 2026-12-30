"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HardDrive, Paperclip, Plus, Search, X } from "lucide-react";
import { HARDWARE_STATUS_OPTIONS } from "@/lib/constants";
import { formatDisplayDate, formatInr, getWarrantyState } from "@/lib/format";
import type { Category, HardwareEntry, TeamMember } from "@/lib/types";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { WarrantyBadge } from "./WarrantyBadge";

interface AllHardwareClientProps {
  entries: HardwareEntry[];
  categories: Category[];
  teamMembers: TeamMember[];
  initialWarrantyFilter?: string;
  errorMessage?: string | null;
}

export function AllHardwareClient({
  entries,
  categories,
  teamMembers,
  initialWarrantyFilter = "all",
  errorMessage,
}: AllHardwareClientProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [warrantyFilter, setWarrantyFilter] = useState(initialWarrantyFilter);
  const [techFilter, setTechFilter] = useState("all");

  const techOptions = useMemo(() => {
    const names = new Set<string>();
    for (const member of teamMembers) names.add(member.name);
    for (const entry of entries) {
      if (entry.installed_by) names.add(entry.installed_by);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [teamMembers, entries]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return entries.filter((entry) => {
      if (categoryFilter === "uncategorized" && entry.category_id) return false;
      if (
        categoryFilter !== "all" &&
        categoryFilter !== "uncategorized" &&
        entry.category_id !== categoryFilter
      ) {
        return false;
      }
      if (statusFilter !== "all" && entry.status !== statusFilter) return false;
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
  }, [entries, search, categoryFilter, statusFilter, warrantyFilter, techFilter]);

  const hasActiveFilters =
    search.trim().length > 0 ||
    categoryFilter !== "all" ||
    statusFilter !== "all" ||
    warrantyFilter !== "all" ||
    techFilter !== "all";

  function clearFilters() {
    setSearch("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setWarrantyFilter("all");
    setTechFilter("all");
  }

  return (
    <div>
      <PageHeader
        title="All Hardware"
        description={`Showing ${filtered.length} of ${entries.length} ${entries.length === 1 ? "record" : "records"} across all clients.`}
        actions={
          <Link
            href="/hardware/new"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4" />
            Add Hardware
          </Link>
        }
      />

      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </div>
      )}

      {entries.length > 0 && (
        <section className="mb-5 rounded-xl border border-neutral-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative sm:col-span-2 lg:col-span-2">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search item, client, brand, serial #, invoice..."
                className="h-10 w-full rounded-lg border border-neutral-300 bg-white pr-9 pl-9 text-sm text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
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
              className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
              <option value="uncategorized">Uncategorized</option>
            </select>

            <select
              aria-label="Filter by warranty"
              value={warrantyFilter}
              onChange={(e) => setWarrantyFilter(e.target.value)}
              className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
            >
              <option value="all">All Warranties</option>
              <option value="expiring">Expiring (60 days)</option>
              <option value="expired">Expired</option>
              <option value="active">Under Warranty</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
            >
              <option value="all">All Statuses</option>
              {HARDWARE_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {techOptions.length > 0 ? (
              <div className="flex items-center gap-2">
                <label htmlFor="tech-filter" className="text-xs font-medium text-neutral-600">
                  Installed by:
                </label>
                <select
                  id="tech-filter"
                  value={techFilter}
                  onChange={(e) => setTechFilter(e.target.value)}
                  className="h-8 rounded-lg border border-neutral-300 bg-white px-2.5 text-xs text-neutral-950 focus:border-neutral-950 focus:outline-none"
                >
                  <option value="all">Anyone</option>
                  {techOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span />
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-neutral-700 underline underline-offset-2 hover:text-neutral-950"
              >
                Clear all filters
              </button>
            )}
          </div>
        </section>
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={<HardDrive className="h-5 w-5" />}
          title="No hardware records yet"
          description="When your team supplies CCTV, networking gear, computers, or accessories to a client, record it here."
          action={
            <Link
              href="/hardware/new"
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add First Hardware Record
            </Link>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching records"
          description="Try clearing or adjusting your search and filter options."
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
                    <th className="px-4 py-3">Installed</th>
                    <th className="px-4 py-3">Warranty</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {filtered.map((item) => {
                    const fileCount = item.hardware_attachments?.length ?? 0;
                    return (
                      <tr key={item.id} className="transition hover:bg-neutral-50">
                        <td className="max-w-[280px] px-4 py-3.5 align-top">
                          <Link
                            href={`/hardware/${item.id}`}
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
                          {item.category?.name ?? "Uncategorized"}
                        </td>
                        <td className="px-4 py-3.5 text-center align-top font-medium text-neutral-950">
                          {item.quantity}
                        </td>
                        <td className="px-4 py-3.5 align-top text-xs text-neutral-700 whitespace-nowrap">
                          <p>{formatDisplayDate(item.installed_date)}</p>
                          {item.installed_by && (
                            <p className="text-neutral-500">by {item.installed_by}</p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <WarrantyBadge warrantyExpiry={item.warranty_expiry} showWhenNone />
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <StatusBadge status={item.status} compact />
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
                className="block rounded-xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-400"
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
                    × {item.quantity}
                  </span>
                </div>
                <p className="mt-2 text-xs text-neutral-500">
                  {[
                    item.brand,
                    formatDisplayDate(item.installed_date),
                    item.installed_by ? `by ${item.installed_by}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                  <WarrantyBadge warrantyExpiry={item.warranty_expiry} />
                  <StatusBadge status={item.status} compact />
                  {(item.hardware_attachments?.length ?? 0) > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 px-2 py-0.5 text-[11px] text-neutral-600">
                      <Paperclip className="h-3 w-3" />
                      {item.hardware_attachments?.length}
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
