"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { AllHardwareClient } from "@/components/AllHardwareClient";
import { usePortal } from "@/lib/portal-store";

function HardwarePageInner() {
  const searchParams = useSearchParams();
  const warranty = searchParams.get("warranty");
  const date = searchParams.get("date");
  const { hardware, categories, teamMembers, loading, error, refresh } = usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const initialWarrantyFilter =
    warranty === "expiring" || warranty === "expired" || warranty === "active"
      ? warranty
      : "all";

  const initialDateFilter = date === "today" ? "today" : "all";

  return (
    <AllHardwareClient
      entries={hardware}
      categories={categories}
      teamMembers={teamMembers}
      loading={loading}
      initialWarrantyFilter={initialWarrantyFilter}
      initialDateFilter={initialDateFilter}
      errorMessage={error}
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
