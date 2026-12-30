"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { ClientDetailClient } from "@/components/ClientDetailClient";
import { EmptyState } from "@/components/EmptyState";
import { attachSignedUrls } from "@/lib/data";
import { usePortal } from "@/lib/portal-store";
import { createClient } from "@/lib/supabase/client";
import type { HardwareEntry } from "@/lib/types";

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    clients,
    hardware,
    categories,
    userEmail,
    loading,
    refresh,
    upsertClient,
    removeClient,
  } = usePortal();

  const [entriesWithUrls, setEntriesWithUrls] = useState<HardwareEntry[] | null>(
    null
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const client = useMemo(
    () => clients.find((c) => c.id === id) ?? null,
    [clients, id]
  );

  const clientEntries = useMemo(
    () => hardware.filter((item) => item.client_id === id),
    [hardware, id]
  );

  // Lazily fetch photo thumbnails for this client without blocking instant render
  useEffect(() => {
    if (!client) return;
    let cancelled = false;

    async function loadThumbnails() {
      const supabase = createClient();
      const { data } = await supabase
        .from("hardware_entries")
        .select("*, category:categories(id, name), hardware_attachments(*)")
        .eq("client_id", id)
        .order("installed_date", { ascending: false })
        .order("created_at", { ascending: false });

      if (cancelled || !data) return;

      const normalized: HardwareEntry[] = (data as unknown[]).map((raw) => {
        const item = raw as HardwareEntry & {
          category: { id: string; name: string } | { id: string; name: string }[] | null;
        };
        return {
          ...item,
          category: Array.isArray(item.category)
            ? item.category[0] ?? null
            : item.category,
        };
      });
      const enriched = await attachSignedUrls(supabase, normalized);
      if (!cancelled) setEntriesWithUrls(enriched);
    }

    void loadThumbnails();
    return () => {
      cancelled = true;
    };
  }, [client, id, clientEntries.length]);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-48 rounded bg-neutral-200" />
        <div className="h-28 rounded-xl border border-neutral-200 bg-white" />
        <div className="h-24 rounded-xl border border-neutral-200 bg-white" />
      </div>
    );
  }

  if (!client) {
    return (
      <EmptyState
        icon={<Building2 className="h-5 w-5" />}
        title="Client not found"
        description="This client may have been deleted."
        action={
          <Link
            href="/clients"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white"
          >
            Back to Clients
          </Link>
        }
      />
    );
  }

  return (
    <ClientDetailClient
      client={client}
      entries={entriesWithUrls ?? clientEntries}
      categories={categories}
      userEmail={userEmail || null}
      onClientUpdated={upsertClient}
      onClientDeleted={removeClient}
    />
  );
}
