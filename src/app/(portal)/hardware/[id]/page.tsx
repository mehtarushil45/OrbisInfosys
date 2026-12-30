import { notFound } from "next/navigation";
import { HardwareDetailClient } from "@/components/HardwareDetailClient";
import { attachSignedUrls } from "@/lib/data";
import { createClient, getCurrentUser } from "@/lib/supabase/server";
import type { HardwareEntry } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function HardwareDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  const [entryRes] = await Promise.all([
    supabase
      .from("hardware_entries")
      .select(
        "*, client:clients(id, name, city), category:categories(id, name), hardware_attachments(*)"
      )
      .eq("id", id)
      .single(),
  ]);

  if (entryRes.error || !entryRes.data) notFound();

  const raw = entryRes.data as HardwareEntry & {
    client: { id: string; name: string; city: string | null } | { id: string; name: string; city: string | null }[] | null;
    category: { id: string; name: string } | { id: string; name: string }[] | null;
  };
  const normalized: HardwareEntry = {
    ...raw,
    client: Array.isArray(raw.client) ? raw.client[0] ?? null : raw.client,
    category: Array.isArray(raw.category) ? raw.category[0] ?? null : raw.category,
  };

  const [withUrls] = await attachSignedUrls(supabase, [normalized]);

  return (
    <HardwareDetailClient
      entry={withUrls}
      userEmail={user?.email ?? null}
    />
  );
}
