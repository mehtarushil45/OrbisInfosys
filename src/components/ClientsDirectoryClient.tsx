"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  Building2,
  MapPin,
  Phone,
  Plus,
  Search,
  User,
  X,
} from "lucide-react";
import { ClientFormModal } from "./ClientFormModal";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { formatDisplayDate, toTelHref } from "@/lib/format";
import type { ClientWithSummary } from "@/lib/types";

interface ClientsDirectoryClientProps {
  initialClients: ClientWithSummary[];
  userEmail: string | null;
  errorMessage?: string | null;
}

export function ClientsDirectoryClient({
  initialClients,
  userEmail,
  errorMessage,
}: ClientsDirectoryClientProps) {
  const router = useRouter();
  const [clients, setClients] = useState(initialClients);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "name">("recent");
  const [modalOpen, setModalOpen] = useState(false);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = query
      ? clients.filter((c) =>
          [c.name, c.contact_person, c.phone, c.city, c.address, c.gstin]
            .filter(Boolean)
            .some((field) => String(field).toLowerCase().includes(query))
        )
      : clients;

    return [...list].sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
    });
  }, [clients, search, sortBy]);

  return (
    <div>
      <PageHeader
        title="Clients"
        description={`${clients.length} ${clients.length === 1 ? "company" : "companies"} in your directory.`}
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
          >
            <Plus className="h-4 w-4" />
            Add Client
          </button>
        }
      />

      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errorMessage}
        </div>
      )}

      {clients.length > 0 && (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company, contact, phone, city..."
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

          <div className="flex items-center gap-2">
            <label htmlFor="client-sort" className="text-xs font-medium text-neutral-600">
              Sort:
            </label>
            <select
              id="client-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "recent" | "name")}
              className="h-10 rounded-lg border border-neutral-300 bg-white px-3 text-sm text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
            >
              <option value="recent">Recently Updated</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>
      )}

      {clients.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No clients added yet"
          description="Add the first company you visit so everyone on the team can see what hardware is installed there."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add First Client
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No matching clients"
          description={`No company matches "${search.trim()}". Try a different keyword.`}
          action={
            <button
              type="button"
              onClick={() => setSearch("")}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              Clear Search
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((client) => {
            const telHref = toTelHref(client.phone);
            return (
              <article
                key={client.id}
                className="flex flex-col rounded-xl border border-neutral-200 bg-white p-5 transition hover:border-neutral-400"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/clients/${client.id}`}
                    className="min-w-0 text-base font-semibold text-neutral-950 hover:underline"
                  >
                    <span className="line-clamp-2">{client.name}</span>
                  </Link>
                  <span className="shrink-0 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-medium text-neutral-800 whitespace-nowrap">
                    {client.hardware_count}{" "}
                    {client.hardware_count === 1 ? "record" : "records"}
                  </span>
                </div>

                <div className="mt-3 flex-1 space-y-1.5 text-sm text-neutral-600">
                  {client.contact_person && (
                    <p className="flex items-center gap-2 truncate">
                      <User className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      <span className="truncate">{client.contact_person}</span>
                    </p>
                  )}
                  {client.phone && (
                    <p className="flex items-center gap-2 truncate">
                      <Phone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      {telHref ? (
                        <a href={telHref} className="truncate hover:text-neutral-950 hover:underline">
                          {client.phone}
                        </a>
                      ) : (
                        <span className="truncate">{client.phone}</span>
                      )}
                    </p>
                  )}
                  {(client.city || client.address) && (
                    <p className="flex items-center gap-2 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                      <span className="truncate">{client.city || client.address}</span>
                    </p>
                  )}
                </div>

                <p className="mt-4 text-xs text-neutral-500">
                  {client.last_installed_date
                    ? `Last supply: ${formatDisplayDate(client.last_installed_date)}`
                    : "No hardware logged yet"}
                </p>

                <div className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3">
                  <Link
                    href={`/clients/${client.id}`}
                    className="inline-flex h-9 flex-1 items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50"
                  >
                    Open Details
                  </Link>
                  <Link
                    href={`/hardware/new?clientId=${client.id}`}
                    className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white transition hover:bg-neutral-800 whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Item
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ClientFormModal
        open={modalOpen}
        userEmail={userEmail}
        onClose={() => setModalOpen(false)}
        onSaved={(newClient) => {
          setClients((current) => [
            {
              ...newClient,
              hardware_count: 0,
              total_quantity: 0,
              last_installed_date: null,
            },
            ...current,
          ]);
          setModalOpen(false);
          router.refresh();
        }}
      />
    </div>
  );
}
