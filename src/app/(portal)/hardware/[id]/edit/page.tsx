"use client";

import { use, useEffect, useMemo } from "react";
import Link from "next/link";
import { HardDrive } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { HardwareForm } from "@/components/HardwareForm";
import { PageHeader } from "@/components/PageHeader";
import { usePortal } from "@/lib/portal-store";

export default function EditHardwarePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { clients, hardware, categories, teamMembers, userEmail, loading, refresh, upsertClient } =
    usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const entry = useMemo(
    () => hardware.find((item) => item.id === id) ?? null,
    [hardware, id]
  );

  const clientOptions = useMemo(
    () =>
      clients
        .map((c) => ({ id: c.id, name: c.name, city: c.city }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [clients]
  );

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 animate-pulse">
        <div className="h-8 w-44 rounded bg-neutral-200" />
        <div className="h-64 rounded-xl border border-neutral-200 bg-white" />
      </div>
    );
  }

  if (!entry) {
    return (
      <EmptyState
        icon={<HardDrive className="h-5 w-5" />}
        title="Item not found"
        description="This record may have been deleted."
        action={
          <Link
            href="/hardware"
            className="inline-flex h-10 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white"
          >
            Back to Hardware
          </Link>
        }
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit Hardware"
        backHref={`/hardware/${id}`}
        backLabel="Back"
      />

      <HardwareForm
        key={entry.id}
        mode="edit"
        clients={clientOptions}
        categories={categories}
        teamMembers={teamMembers}
        userEmail={userEmail || null}
        initialEntry={entry}
        onClientCreated={upsertClient}
        onSaved={() => void refresh({ force: true })}
      />
    </div>
  );
}
