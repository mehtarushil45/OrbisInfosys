"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Building2, MapPin, Phone, Plus, Search, User, X } from "lucide-react";
import { ClientFormModal } from "./ClientFormModal";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { formatDisplayDate, toTelHref } from "@/lib/format";
import type { Client, ClientWithSummary } from "@/lib/types";

interface ClientsDirectoryClientProps {
  clients: ClientWithSummary[];
  loading: boolean;
  userEmail: string | null;
  errorMessage?: string | null;
  onClientSaved: (client: Client) => void;
}

export function ClientsDirectoryClient({
  clients,
  loading,
  userEmail,
  errorMessage,
  onClientSaved,
}: ClientsDirectoryClientProps) {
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
        actions={
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-[#06323B] to-[#0B5563] px-4 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(6,50,59,0.20)] transition hover:opacity-95 sm:h-10"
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

      {!loading && clients.length > 0 && (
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
              placeholder="Search client..."
              className="h-11 w-full rounded-lg border border-neutral-300 bg-white pr-9 pl-9 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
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
            aria-label="Sort clients"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as "recent" | "name")}
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
          >
            <option value="recent">Recent</option>
            <option value="name">A–Z</option>
          </select>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="space-y-3 rounded-xl border border-neutral-200 bg-white p-5">
              <div className="h-5 w-2/3 rounded bg-neutral-200" />
              <div className="h-3.5 w-1/2 rounded bg-neutral-200/70" />
              <div className="h-9 w-full rounded-lg bg-neutral-200/60" />
            </div>
          ))}
        </div>
      ) : clients.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-5 w-5" />}
          title="No clients yet"
          description="Add your first client company."
          action={
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add Client
            </button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="h-5 w-5" />}
          title="No match"
          description={`Nothing matched "${search.trim()}".`}
          action={
            <button
              type="button"
              onClick={() => setSearch("")}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              Clear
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
                className="flex flex-col rounded-2xl bg-white p-5 shadow-[0_2px_12px_rgba(6,50,59,0.04)] ring-1 ring-neutral-900/6 transition hover:shadow-[0_8px_24px_rgba(6,50,59,0.09)] hover:ring-[#0B5563]/25"
              >
                <div className="flex items-start justify-between gap-3">
                  <Link
                    href={`/clients/${client.id}`}
                    prefetch
                    className="min-w-0 text-base font-semibold text-neutral-950 hover:underline"
                  >
                    <span className="line-clamp-2">{client.name}</span>
                  </Link>
                  <span className="shrink-0 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-medium text-neutral-800 whitespace-nowrap">
                    {client.hardware_count}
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

                {client.last_installed_date && (
                  <p className="mt-3 text-xs text-neutral-500">
                    Last: {formatDisplayDate(client.last_installed_date)}
                  </p>
                )}

                <div className="mt-3 flex items-center gap-2 border-t border-neutral-100 pt-3">
                  <Link
                    href={`/clients/${client.id}`}
                    prefetch
                    className="inline-flex h-10 flex-1 items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 text-xs font-semibold text-neutral-900 transition hover:bg-neutral-50 sm:h-9"
                  >
                    Open
                  </Link>
                  <Link
                    href={`/hardware/new?clientId=${client.id}`}
                    prefetch
                    className="inline-flex h-10 items-center justify-center gap-1 rounded-xl bg-[#0B5563] px-3.5 text-xs font-semibold text-white transition hover:bg-[#08434E] whitespace-nowrap sm:h-9"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add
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
          onClientSaved(newClient);
          setModalOpen(false);
        }}
      />
    </div>
  );
}
