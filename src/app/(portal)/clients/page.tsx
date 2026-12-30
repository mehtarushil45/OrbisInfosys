"use client";

import { useEffect } from "react";
import { ClientsDirectoryClient } from "@/components/ClientsDirectoryClient";
import { usePortal } from "@/lib/portal-store";

export default function ClientsPage() {
  const { clients, userEmail, loading, error, refresh, upsertClient } = usePortal();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <ClientsDirectoryClient
      clients={clients}
      loading={loading}
      userEmail={userEmail || null}
      errorMessage={error}
      onClientSaved={upsertClient}
    />
  );
}
