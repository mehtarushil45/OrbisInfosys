import { AllHardwareClient } from "@/components/AllHardwareClient";
import { createClient } from "@/lib/supabase/server";
import type { Category, HardwareEntry, TeamMember } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function AllHardwarePage({
  searchParams,
}: {
  searchParams: Promise<{ warranty?: string }>;
}) {
  const { warranty } = await searchParams;
  const supabase = await createClient();

  const [entriesRes, categoriesRes, teamRes] = await Promise.all([
    supabase
      .from("hardware_entries")
      .select(
        "*, client:clients(id, name, city), category:categories(id, name), hardware_attachments(id)"
      )
      .order("installed_date", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
    supabase.from("team_members").select("*").order("name", { ascending: true }),
  ]);

  const entries: HardwareEntry[] = ((entriesRes.data ?? []) as unknown[]).map(
    (raw) => {
      const item = raw as HardwareEntry & {
        client: { id: string; name: string; city: string | null } | { id: string; name: string; city: string | null }[] | null;
        category: { id: string; name: string } | { id: string; name: string }[] | null;
      };
      return {
        ...item,
        client: Array.isArray(item.client) ? item.client[0] ?? null : item.client,
        category: Array.isArray(item.category)
          ? item.category[0] ?? null
          : item.category,
      };
    }
  );

  const initialWarrantyFilter =
    warranty === "expiring" || warranty === "expired" || warranty === "active"
      ? warranty
      : "all";

  return (
    <AllHardwareClient
      entries={entries}
      categories={(categoriesRes.data ?? []) as Category[]}
      teamMembers={(teamRes.data ?? []) as TeamMember[]}
      initialWarrantyFilter={initialWarrantyFilter}
      errorMessage={entriesRes.error?.message ?? null}
    />
  );
}
