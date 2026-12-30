import { notFound } from "next/navigation";
import { ClientDetailClient } from "@/components/ClientDetailClient";
import { attachSignedUrls } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import type { Category, Client, HardwareEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [clientRes, entriesRes, categoriesRes] = await Promise.all([
    supabase.from("clients").select("*").eq("id", id).single(),
    supabase
      .from("hardware_entries")
      .select("*, category:categories(id, name), hardware_attachments(*)")
      .eq("client_id", id)
      .order("installed_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  if (clientRes.error || !clientRes.data) {
    notFound();
  }

  const normalizedEntries: HardwareEntry[] = (
    (entriesRes.data ?? []) as unknown[]
  ).map((raw) => {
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

  const entriesWithUrls = await attachSignedUrls(supabase, normalizedEntries);

  return (
    <ClientDetailClient
      initialClient={clientRes.data as Client}
      entries={entriesWithUrls}
      categories={(categoriesRes.data ?? []) as Category[]}
      userEmail={user?.email ?? null}
    />
  );
}
