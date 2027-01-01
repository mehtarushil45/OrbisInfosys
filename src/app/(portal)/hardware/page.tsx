"use client";

import { Suspense, useEffect, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import { AllHardwareClient } from "@/components/AllHardwareClient";
import { usePortal } from "@/lib/portal-store";

function HardwarePageInner() {
  const searchParams = useSearchParams();
  const warranty = searchParams.get("warranty");
  const date = searchParams.get("date");
  const {
    clients,
    hardware,
    categories,
    teamMembers,
    userEmail,
    loading,
    error,
    refresh,
    upsertClient,
  } = usePortal();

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

  const initialWarrantyFilter =
    warranty === "expiring" || warranty === "expired" || warranty === "active"
      ? warranty
      : "all";

  const initialDateFilter = date === "today" ? "today" : "all";

  return (
    <AllHardwareClient
      entries={hardware}
      clients={clientOptions}
      categories={categories}
      teamMembers={teamMembers}
      userEmail={userEmail || null}
      loading={loading}
      initialWarrantyFilter={initialWarrantyFilter}
      initialDateFilter={initialDateFilter}
      errorMessage={error}
      onClientCreated={upsertClient}
      onHardwareSaved={() => void refresh({ force: true })}
    />
  );
}

export default function AllHardwarePage() {
  return (
    <Suspense fallback={<div className="h-64 rounded-xl bg-neutral-100 animate-pulse" />}>
      <HardwarePageInner />
    </Suspense>
  );
}
