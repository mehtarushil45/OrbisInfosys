import { ClientsDirectoryClient } from "@/components/ClientsDirectoryClient";
import { createClient } from "@/lib/supabase/server";
import type { Client, ClientWithSummary } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function ClientsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [clientsRes, hardwareRes] = await Promise.all([
    supabase
      .from("clients")
      .select("*")
      .order("updated_at", { ascending: false }),
    supabase
      .from("hardware_entries")
      .select("client_id, quantity, installed_date"),
  ]);

  const summaryMap = new Map<
    string,
    { count: number; totalQty: number; lastDate: string | null }
  >();

  for (const row of hardwareRes.data ?? []) {
    const clientId = row.client_id as string;
    const qty = Number(row.quantity) || 0;
    const date = (row.installed_date as string | null) ?? null;
    const current = summaryMap.get(clientId) ?? {
      count: 0,
      totalQty: 0,
      lastDate: null,
    };
    current.count += 1;
    current.totalQty += qty;
    if (date && (!current.lastDate || date > current.lastDate)) {
      current.lastDate = date;
    }
    summaryMap.set(clientId, current);
  }

  const clients: ClientWithSummary[] = ((clientsRes.data ?? []) as Client[]).map(
    (client) => {
      const summary = summaryMap.get(client.id);
      return {
        ...client,
        hardware_count: summary?.count ?? 0,
        total_quantity: summary?.totalQty ?? 0,
        last_installed_date: summary?.lastDate ?? null,
      };
    }
  );

  return (
    <ClientsDirectoryClient
      initialClients={clients}
      userEmail={user?.email ?? null}
      errorMessage={clientsRes.error?.message ?? hardwareRes.error?.message ?? null}
    />
  );
}
