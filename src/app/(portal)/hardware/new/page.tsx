import { HardwareForm } from "@/components/HardwareForm";
import { PageHeader } from "@/components/PageHeader";
import { createClient } from "@/lib/supabase/server";
import type { Category, Client, HardwareEntry, TeamMember } from "@/lib/types";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function NewHardwarePage({
  searchParams,
}: {
  searchParams: Promise<{ clientId?: string; duplicateFrom?: string }>;
}) {
  const { clientId, duplicateFrom } = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [clientsRes, categoriesRes, teamRes, dupRes] = await Promise.all([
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
    duplicateFrom && UUID_REGEX.test(duplicateFrom)
      ? supabase
          .from("hardware_entries")
          .select("*")
          .eq("id", duplicateFrom)
          .single()
      : Promise.resolve({ data: null }),
  ]);

  const clients = (clientsRes.data ?? []) as Pick<Client, "id" | "name" | "city">[];
  const preselectedClientId =
    clientId && UUID_REGEX.test(clientId) ? clientId : undefined;
  const duplicateEntry = dupRes.data
    ? ({
        ...(dupRes.data as HardwareEntry),
        serial_numbers: null,
        invoice_number: null,
      } as HardwareEntry)
    : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Add Hardware Record"
        description="Log hardware, CCTV, networking, or IT equipment supplied to a client company."
        backHref={preselectedClientId ? `/clients/${preselectedClientId}` : "/hardware"}
        backLabel={preselectedClientId ? "Back to Client" : "Back to Hardware"}
      />

      <HardwareForm
        mode="create"
        clients={clients}
        categories={(categoriesRes.data ?? []) as Category[]}
        teamMembers={(teamRes.data ?? []) as TeamMember[]}
        userEmail={user?.email ?? null}
        initialEntry={duplicateEntry}
        preselectedClientId={preselectedClientId}
      />
    </div>
  );
}
