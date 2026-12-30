import { SettingsClient } from "@/components/SettingsClient";
import { createClient } from "@/lib/supabase/server";
import type { Category, TeamMember } from "@/lib/types";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const supabase = await createClient();

  const [teamRes, categoriesRes] = await Promise.all([
    supabase.from("team_members").select("*").order("name", { ascending: true }),
    supabase
      .from("categories")
      .select("*")
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true }),
  ]);

  return (
    <SettingsClient
      initialTeamMembers={(teamRes.data ?? []) as TeamMember[]}
      initialCategories={(categoriesRes.data ?? []) as Category[]}
    />
  );
}
