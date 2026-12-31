"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Building2, HardDrive, Loader2, Search, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDisplayDate } from "@/lib/format";

interface SearchClientResult {
  id: string;
  name: string;
  city: string | null;
  phone: string | null;
}

interface SearchHardwareResult {
  id: string;
  title: string;
  brand: string | null;
  model: string | null;
  serial_numbers: string | null;
  installed_date: string;
  client: { id: string; name: string } | null;
}

function sanitizePostgrestQuery(raw: string): string {
  return raw.replace(/[,()"'\\]/g, " ").replace(/\s+/g, " ").trim();
}

export function GlobalSearch() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [clients, setClients] = useState<SearchClientResult[]>([]);
  const [hardware, setHardware] = useState<SearchHardwareResult[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const term = sanitizePostgrestQuery(query);
    if (term.length < 2) {
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setSearchError(null);
      try {
        const supabase = createClient();
        const pattern = `%${term}%`;

        const [clientRes, hwRes] = await Promise.all([
          supabase
            .from("clients")
            .select("id, name, city, phone")
            .or(
              `name.ilike.${pattern},city.ilike.${pattern},contact_person.ilike.${pattern},phone.ilike.${pattern}`
            )
            .order("updated_at", { ascending: false })
            .limit(5),
          supabase
            .from("hardware_entries")
            .select(
              "id, title, brand, model, serial_numbers, installed_date, client:clients(id, name)"
            )
            .or(
              `title.ilike.${pattern},brand.ilike.${pattern},model.ilike.${pattern},serial_numbers.ilike.${pattern},invoice_number.ilike.${pattern}`
            )
            .order("installed_date", { ascending: false })
            .limit(6),
        ]);

        if (cancelled) return;
        if (clientRes.error || hwRes.error) {
          throw new Error(clientRes.error?.message ?? hwRes.error?.message ?? "Search failed");
        }
        setClients((clientRes.data ?? []) as SearchClientResult[]);
        setHardware(
          ((hwRes.data ?? []) as unknown[]).map((row) => {
            const item = row as {
              id: string;
              title: string;
              brand: string | null;
              model: string | null;
              serial_numbers: string | null;
              installed_date: string;
              client: { id: string; name: string } | { id: string; name: string }[] | null;
            };
            return {
              ...item,
              client: Array.isArray(item.client) ? item.client[0] ?? null : item.client,
            };
          })
        );
      } catch {
        if (!cancelled) {
          setSearchError("Could not run search. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const showDropdown = open && query.trim().length >= 2;
  const hasResults = clients.length > 0 || hardware.length > 0;

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 h-5 w-5 -translate-y-1/2 text-[#0B5563]"
        />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            const nextValue = e.target.value;
            setQuery(nextValue);
            setOpen(true);
            if (sanitizePostgrestQuery(nextValue).length < 2) {
              setClients([]);
              setHardware([]);
              setLoading(false);
              setSearchError(null);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
          }}
          placeholder="Search company, CCTV, brand, model, or serial number..."
          aria-label="Search clients and hardware"
          className="h-12 w-full rounded-2xl border border-white/90 bg-white/80 pr-10 pl-11 text-base text-[#0A1417] shadow-[0_4px_20px_rgba(6,50,59,0.06)] placeholder:text-[#526368]/80 backdrop-blur-xl transition focus:border-[#0B5563]/50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B5563]/20 sm:text-sm"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setClients([]);
              setHardware([]);
              setLoading(false);
              setSearchError(null);
            }}
            aria-label="Clear search"
            className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {showDropdown && (
        <div className="absolute inset-x-0 top-[calc(100%+8px)] z-40 max-h-[70vh] overflow-y-auto rounded-2xl border border-white/85 bg-white/92 p-2 shadow-[0_14px_40px_rgba(15,23,42,0.14)] ring-1 ring-neutral-900/5 backdrop-blur-xl">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-sm text-neutral-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching...
            </div>
          ) : searchError ? (
            <p className="px-3 py-4 text-center text-sm text-[#DC2626]">{searchError}</p>
          ) : !hasResults ? (
            <p className="px-3 py-5 text-center text-sm text-neutral-500">
              No clients or hardware found matching &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="space-y-3">
              {clients.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    Clients
                  </p>
                  <div className="space-y-0.5">
                    {clients.map((client) => (
                      <Link
                        key={client.id}
                        href={`/clients/${client.id}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition hover:bg-neutral-100"
                      >
                        <Building2 className="h-4 w-4 shrink-0 text-neutral-500" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-neutral-950">
                            {client.name}
                          </p>
                          {(client.city || client.phone) && (
                            <p className="truncate text-xs text-neutral-500">
                              {[client.city, client.phone].filter(Boolean).join(" · ")}
                            </p>
                          )}
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {hardware.length > 0 && (
                <div>
                  <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                    Hardware Records
                  </p>
                  <div className="space-y-0.5">
                    {hardware.map((item) => (
                      <Link
                        key={item.id}
                        href={`/hardware/${item.id}`}
                        onClick={() => setOpen(false)}
                        className="flex items-center gap-3 rounded-lg px-2.5 py-2 transition hover:bg-neutral-100"
                      >
                        <HardDrive className="h-4 w-4 shrink-0 text-neutral-500" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-neutral-950">
                            {item.title}
                          </p>
                          <p className="truncate text-xs text-neutral-500">
                            {[
                              item.client?.name,
                              item.brand,
                              formatDisplayDate(item.installed_date),
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
