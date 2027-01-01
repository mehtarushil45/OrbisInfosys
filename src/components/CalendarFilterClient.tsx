"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  Building2,
  CalendarDays,
  HardDrive,
  MapPin,
  Paperclip,
  Phone,
  Search,
  X,
} from "lucide-react";
import { formatDisplayDate, toLocalIsoDate, toTelHref } from "@/lib/format";
import type { ClientWithSummary, HardwareEntry } from "@/lib/types";
import { cn } from "@/lib/utils";
import {
  buildActivityDates,
  createInitialDateFilter,
  DateFilterPicker,
  isIsoInRange,
  resolveDateFilter,
  type DateFilterValue,
} from "./DateFilterPicker";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { WarrantyBadge } from "./WarrantyBadge";

type TypeFilter = "all" | "clients" | "hardware";

interface CalendarFilterClientProps {
  clients: ClientWithSummary[];
  hardware: HardwareEntry[];
  loading: boolean;
  errorMessage?: string | null;
}

export function CalendarFilterClient({
  clients,
  hardware,
  loading,
  errorMessage,
}: CalendarFilterClientProps) {
  const [dateFilter, setDateFilter] = useState<DateFilterValue>(() =>
    createInitialDateFilter("today")
  );
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [search, setSearch] = useState("");

  const resolved = useMemo(() => resolveDateFilter(dateFilter), [dateFilter]);

  const activityDates = useMemo(
    () => buildActivityDates(clients, hardware),
    [clients, hardware]
  );

  // Filter hardware & clients by effective range + search
  const { matchingHardware, matchingClients } = useMemo(() => {
    const query = search.trim().toLowerCase();

    const dateHardware = hardware.filter((item) =>
      isIsoInRange(
        toLocalIsoDate(item.installed_date),
        resolved.startIso,
        resolved.endIso
      )
    );

    const hardwareCountByClient = new Map<string, number>();
    for (const item of dateHardware) {
      hardwareCountByClient.set(
        item.client_id,
        (hardwareCountByClient.get(item.client_id) ?? 0) + 1
      );
    }

    const filteredHardware = query
      ? dateHardware.filter((item) =>
          [
            item.title,
            item.brand,
            item.model,
            item.serial_numbers,
            item.installed_by,
            item.client?.name,
            item.client?.city,
            item.category?.name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase()
            .includes(query)
        )
      : dateHardware;

    const dateClients = clients
      .map((client) => {
        const createdIso = toLocalIsoDate(client.created_at);
        const createdInRange = isIsoInRange(
          createdIso,
          resolved.startIso,
          resolved.endIso
        );
        const hwInRangeCount = hardwareCountByClient.get(client.id) ?? 0;
        return {
          client,
          createdIso,
          createdInRange,
          hwInRangeCount,
        };
      })
      .filter((row) => row.createdInRange || row.hwInRangeCount > 0);

    const filteredClients = query
      ? dateClients.filter(({ client }) =>
          [client.name, client.contact_person, client.phone, client.city, client.address]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(query))
        )
      : dateClients;

    return {
      matchingHardware: filteredHardware,
      matchingClients: filteredClients,
    };
  }, [clients, hardware, resolved.startIso, resolved.endIso, search]);

  const totalMatches = matchingClients.length + matchingHardware.length;
  const showClients = typeFilter === "all" || typeFilter === "clients";
  const showHardware = typeFilter === "all" || typeFilter === "hardware";

  return (
    <div className="space-y-4">
      <PageHeader title="Calendar" />

      {errorMessage && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </div>
      )}

      {/* Date Controls Card */}
      <section className="rounded-2xl bg-white p-3.5 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 sm:p-4">
        <DateFilterPicker
          value={dateFilter}
          onChange={setDateFilter}
          activityDates={activityDates}
          idPrefix="calendar"
        />
      </section>

      {/* Type Switch + Search */}
      <section className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex w-full rounded-xl bg-white p-1 shadow-[0_2px_10px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 sm:w-auto">
          {(
            [
              { id: "all", label: `All (${totalMatches})` },
              { id: "clients", label: `Clients (${matchingClients.length})` },
              { id: "hardware", label: `Hardware (${matchingHardware.length})` },
            ] as const
          ).map((tab) => {
            const active = typeFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={cn(
                  "flex-1 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition sm:flex-none sm:text-sm",
                  active
                    ? "bg-[#0B5563]/12 text-[#06323B]"
                    : "text-neutral-600 hover:text-neutral-950"
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search client, item, serial..."
            className="h-11 w-full rounded-xl border border-neutral-300 bg-white pr-9 pl-9 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-[#0B5563] focus:outline-none sm:h-10 sm:text-sm"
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
      </section>

      {/* Results */}
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 rounded-2xl border border-neutral-200 bg-white p-4">
              <div className="h-4 w-2/3 rounded bg-neutral-200" />
              <div className="h-3 w-1/2 rounded bg-neutral-200/70" />
            </div>
          ))}
        </div>
      ) : (showClients ? matchingClients.length : 0) +
          (showHardware ? matchingHardware.length : 0) ===
        0 ? (
        <EmptyState
          icon={<CalendarDays className="h-5 w-5" />}
          title="Nothing for this date"
          description={
            search.trim()
              ? "Try clearing your search or picking another date."
              : "No clients or hardware recorded for this date."
          }
          action={
            search.trim() ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
              >
                Clear Search
              </button>
            ) : dateFilter.preset !== "all" ? (
              <button
                type="button"
                onClick={() => setDateFilter({ ...dateFilter, preset: "all" })}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
              >
                View All Dates
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-5">
          {showClients && matchingClients.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <Building2 className="h-4 w-4 text-[#0B5563]" />
                <h2 className="text-sm font-semibold text-[#0A1417]">
                  Clients ({matchingClients.length})
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {matchingClients.map(({ client, createdIso, createdInRange, hwInRangeCount }) => {
                  const telHref = toTelHref(client.phone);
                  return (
                    <article
                      key={client.id}
                      className="flex flex-col rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 transition hover:shadow-[0_6px_18px_rgba(6,50,59,0.08)] hover:ring-[#0B5563]/25"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/clients/${client.id}`}
                          prefetch
                          className="min-w-0 text-sm font-semibold text-[#0A1417] hover:underline"
                        >
                          <span className="line-clamp-2">{client.name}</span>
                        </Link>
                        {createdInRange && (
                          <span className="shrink-0 rounded-full bg-[#0B5563]/10 px-2 py-0.5 text-[11px] font-semibold text-[#06323B]">
                            New
                          </span>
                        )}
                      </div>

                      <div className="mt-2 space-y-1 text-xs text-neutral-600">
                        {client.phone && (
                          <p className="flex items-center gap-1.5 truncate">
                            <Phone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                            {telHref ? (
                              <a href={telHref} className="truncate hover:underline">
                                {client.phone}
                              </a>
                            ) : (
                              <span className="truncate">{client.phone}</span>
                            )}
                          </p>
                        )}
                        {(client.city || client.address) && (
                          <p className="flex items-center gap-1.5 truncate">
                            <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                            <span className="truncate">{client.city || client.address}</span>
                          </p>
                        )}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2.5 text-xs text-neutral-500">
                        <span>
                          {hwInRangeCount > 0
                            ? `${hwInRangeCount} hardware ${hwInRangeCount === 1 ? "item" : "items"}`
                            : createdIso
                              ? `Added ${formatDisplayDate(createdIso)}`
                              : "—"}
                        </span>
                        <Link
                          href={`/clients/${client.id}`}
                          prefetch
                          className="font-semibold text-[#0B5563] hover:underline"
                        >
                          Open
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {showHardware && matchingHardware.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2 px-0.5">
                <HardDrive className="h-4 w-4 text-[#0B5563]" />
                <h2 className="text-sm font-semibold text-[#0A1417]">
                  Hardware ({matchingHardware.length})
                </h2>
              </div>

              <div className="space-y-2.5">
                {matchingHardware.map((item) => {
                  const firstSerial = item.serial_numbers
                    ?.split(/\r?\n/)
                    .map((s) => s.trim())
                    .find(Boolean);
                  const fileCount = item.hardware_attachments?.length ?? 0;
                  return (
                    <Link
                      key={item.id}
                      href={`/hardware/${item.id}`}
                      prefetch
                      className="block rounded-2xl bg-white p-4 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 transition active:scale-[0.99] hover:shadow-[0_6px_18px_rgba(6,50,59,0.08)] hover:ring-[#0B5563]/25"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-[#0A1417]">
                            {item.title}
                          </h3>
                          <p className="mt-0.5 text-xs font-medium text-neutral-700">
                            {item.client?.name ?? "—"}
                            {item.category ? ` · ${item.category.name}` : ""}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-lg bg-[#0B5563]/10 px-2 py-0.5 text-xs font-semibold text-[#06323B] tabular-nums">
                          ×{item.quantity}
                        </span>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-neutral-100 pt-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {firstSerial && (
                            <span className="rounded-md border border-[#DFE7EA] bg-neutral-50 px-2 py-0.5 font-mono text-xs text-neutral-900">
                              {firstSerial}
                            </span>
                          )}
                          <WarrantyBadge warrantyExpiry={item.warranty_expiry} />
                          {fileCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-xs text-neutral-500">
                              <Paperclip className="h-3 w-3" />
                              {fileCount}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-neutral-500 tabular-nums">
                          {formatDisplayDate(item.installed_date)}
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
