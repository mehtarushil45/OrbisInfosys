import { notFound } from "next/navigation";
import { HardwareForm } from "@/components/HardwareForm";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import type { Category, Client, HardwareEntry, TeamMember } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function EditHardwarePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) notFound();

  const supabase = await createClient();
  const [{ data: userData }, entryRes, clientsRes, categoriesRes, teamRes] =
    await Promise.all([
      supabase.auth.getUser(),
      supabase.from("hardware_entries").select("*").eq("id", id).single(),
      supabase
        .from("clients")
        .select("id, name, city")
        .order("name", { ascending: true }),
      supabase
        .from("categories")
        .select("*")
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase.from("team_members").select("*").order("name", { ascending: true }),
    ]);

  if (entryRes.error || !entryRes.data) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Edit Hardware Record"
        description="Update specs, warranty date, status, notes, or upload additional photos."
        backHref={`/hardware/${id}`}
        backLabel="Back to Hardware Details"
      />

      <HardwareForm
        mode="edit"
        clients={(clientsRes.data ?? []) as Pick<Client, "id" | "name" | "city">[]}
        categories={(categoriesRes.data ?? []) as Category[]}
        teamMembers={(teamRes.data ?? []) as TeamMember[]}
        userEmail={userData.user?.email ?? null}
        initialEntry={entryRes.data as HardwareEntry}
      />
    </div>
  );
}
