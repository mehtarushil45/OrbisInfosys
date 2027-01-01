"use client";

import { useEffect } from "react";
import { CalendarFilterClient } from "@/components/CalendarFilterClient";
import { usePortal } from "@/lib/portal-store";

export default function CalendarPage() {
  const { clients, hardware, loading, error, refresh } = usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <CalendarFilterClient
      clients={clients}
      hardware={hardware}
      loading={loading}
      errorMessage={error}
    />
  );
}
