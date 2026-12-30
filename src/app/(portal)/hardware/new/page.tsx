"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { HardwareForm } from "@/components/HardwareForm";
import { PageHeader } from "@/components/PageHeader";
import { usePortal } from "@/lib/portal-store";
import type { HardwareEntry } from "@/lib/types";

function NewHardwareInner() {
  const searchParams = useSearchParams();
  const clientId = searchParams.get("clientId") ?? undefined;
  const duplicateFrom = searchParams.get("duplicateFrom") ?? undefined;

  const { clients, hardware, categories, teamMembers, userEmail, loading, refresh, upsertClient } =
    usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const clientOptions = useMemo(
    () =>
      clients
        .map((c) => ({ id: c.id, name: c.name, city: c.city }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [clients]
  );

  const duplicateEntry = useMemo<HardwareEntry | null>(() => {
    if (!duplicateFrom) return null;
    const found = hardware.find((item) => item.id === duplicateFrom);
    if (!found) return null;
    return { ...found, serial_numbers: null, invoice_number: null };
  }, [duplicateFrom, hardware]);

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add Hardware"
        backHref={clientId ? `/clients/${clientId}` : "/hardware"}
        backLabel={clientId ? "Back to Client" : "Hardware"}
      />

      {loading ? (
        <div className="space-y-4 animate-pulse">
          <div className="h-36 rounded-xl border border-neutral-200 bg-white" />
          <div className="h-64 rounded-xl border border-neutral-200 bg-white" />
        </div>
      ) : (
        <HardwareForm
          key={`${clientId ?? "none"}-${duplicateFrom ?? "new"}`}
          mode="create"
          clients={clientOptions}
          categories={categories}
          teamMembers={teamMembers}
          userEmail={userEmail || null}
          initialEntry={duplicateEntry}
          preselectedClientId={clientId}
          onClientCreated={upsertClient}
          onSaved={() => void refresh({ force: true })}
        />
      )}
    </div>
  );
}

export default function NewHardwarePage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-neutral-100 animate-pulse" />}>
      <NewHardwareInner />
    </Suspense>
  );
}
