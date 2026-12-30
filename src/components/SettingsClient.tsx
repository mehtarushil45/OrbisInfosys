"use client";

import { useState } from "react";
import { Download, Loader2, Plus, Tag, Trash2, Users } from "lucide-react";
import { COMPANY_PROFILE } from "@/lib/constants";
import { buildCsv, getTodayIsoDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Category, Client, HardwareEntry, TeamMember } from "@/lib/types";
import { downloadTextFile, getReadableError } from "@/lib/utils";
import { categorySchema, getFirstZodError, teamMemberSchema } from "@/lib/validators";
import { ConfirmDialog } from "./ConfirmDialog";
import { PageHeader } from "./PageHeader";
import { useToast } from "./Toast";

interface SettingsClientProps {
  teamMembers: TeamMember[];
  categories: Category[];
  onTeamMemberAdded: (member: TeamMember) => void;
  onTeamMemberRemoved: (memberId: string) => void;
  onCategoryAdded: (category: Category) => void;
  onCategoryRemoved: (categoryId: string) => void;
}

export function SettingsClient({
  teamMembers,
  categories,
  onTeamMemberAdded,
  onTeamMemberRemoved,
  onCategoryAdded,
  onCategoryRemoved,
}: SettingsClientProps) {
  const { showToast } = useToast();

  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberPhone, setNewMemberPhone] = useState("");
  const [addingMember, setAddingMember] = useState(false);

  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  const [pendingDeleteMember, setPendingDeleteMember] = useState<TeamMember | null>(null);
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [exporting, setExporting] = useState<"clients" | "hardware" | "json" | null>(null);

  async function handleAddMember(event: React.FormEvent) {
    event.preventDefault();
    const parsed = teamMemberSchema.safeParse({
      name: newMemberName,
      phone: newMemberPhone,
    });
    if (!parsed.success) {
      showToast(getFirstZodError(parsed.error), "error");
      return;
    }

    setAddingMember(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("team_members")
        .insert(parsed.data)
        .select()
        .single();

      if (error || !data) throw new Error(error?.message ?? "Could not add member.");
      onTeamMemberAdded(data as TeamMember);
      setNewMemberName("");
      setNewMemberPhone("");
      showToast(`Added "${data.name}".`);
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setAddingMember(false);
    }
  }

  async function handleConfirmDeleteMember() {
    if (!pendingDeleteMember) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("team_members")
        .delete()
        .eq("id", pendingDeleteMember.id);
      if (error) throw new Error(error.message);
      onTeamMemberRemoved(pendingDeleteMember.id);
      showToast(`Removed "${pendingDeleteMember.name}".`);
      setPendingDeleteMember(null);
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function handleAddCategory(event: React.FormEvent) {
    event.preventDefault();
    const parsed = categorySchema.safeParse({ name: newCategoryName });
    if (!parsed.success) {
      showToast(getFirstZodError(parsed.error), "error");
      return;
    }

    setAddingCategory(true);
    try {
      const supabase = createClient();
      const maxOrder = categories.reduce((max, cat) => Math.max(max, cat.sort_order), 0);
      const { data, error } = await supabase
        .from("categories")
        .insert({ name: parsed.data.name, sort_order: maxOrder + 10 })
        .select()
        .single();

      if (error || !data) throw new Error(error?.message ?? "Could not add category.");
      onCategoryAdded(data as Category);
      setNewCategoryName("");
      showToast(`Added "${data.name}".`);
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setAddingCategory(false);
    }
  }

  async function handleConfirmDeleteCategory() {
    if (!pendingDeleteCategory) return;
    setDeleting(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("categories")
        .delete()
        .eq("id", pendingDeleteCategory.id);
      if (error) throw new Error(error.message);
      onCategoryRemoved(pendingDeleteCategory.id);
      showToast(`Deleted "${pendingDeleteCategory.name}".`);
      setPendingDeleteCategory(null);
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setDeleting(false);
    }
  }

  async function handleExport(kind: "clients" | "hardware" | "json") {
    setExporting(kind);
    try {
      const supabase = createClient();
      const dateStamp = getTodayIsoDate();

      if (kind === "clients") {
        const { data, error } = await supabase
          .from("clients")
          .select("*")
          .order("name", { ascending: true });
        if (error) throw new Error(error.message);

        const csv = buildCsv(
          [
            "Company Name",
            "Contact Person",
            "Phone",
            "Email",
            "City",
            "Address",
            "GSTIN",
            "Notes",
          ],
          ((data ?? []) as Client[]).map((row) => [
            row.name,
            row.contact_person,
            row.phone,
            row.email,
            row.city,
            row.address,
            row.gstin,
            row.notes,
          ])
        );
        downloadTextFile(csv, `orbis-clients-${dateStamp}.csv`, "text/csv;charset=utf-8");
        showToast("Downloaded clients CSV.");
      } else if (kind === "hardware") {
        const { data, error } = await supabase
          .from("hardware_entries")
          .select("*, client:clients(name), category:categories(name)")
          .order("installed_date", { ascending: false });
        if (error) throw new Error(error.message);

        const csv = buildCsv(
          [
            "Client",
            "Category",
            "Item",
            "Qty",
            "Brand",
            "Model",
            "Serial Numbers",
            "Date",
            "Warranty Expiry",
            "Added By",
            "Invoice #",
            "Amount (INR)",
            "Notes",
          ],
          ((data ?? []) as Array<
            Omit<HardwareEntry, "client" | "category"> & {
              client: { name: string } | { name: string }[] | null;
              category: { name: string } | { name: string }[] | null;
            }
          >).map((raw) => {
            const clientObj = Array.isArray(raw.client) ? raw.client[0] : raw.client;
            const catObj = Array.isArray(raw.category) ? raw.category[0] : raw.category;
            return [
              clientObj?.name ?? "",
              catObj?.name ?? "",
              raw.title,
              raw.quantity,
              raw.brand,
              raw.model,
              raw.serial_numbers,
              raw.installed_date,
              raw.warranty_expiry,
              raw.installed_by,
              raw.invoice_number,
              raw.amount_inr,
              raw.notes,
            ];
          })
        );
        downloadTextFile(csv, `orbis-hardware-${dateStamp}.csv`, "text/csv;charset=utf-8");
        showToast("Downloaded hardware CSV.");
      } else {
        const [clientsRes, hardwareRes, attachmentsRes, categoriesRes, teamRes] =
          await Promise.all([
            supabase.from("clients").select("*"),
            supabase.from("hardware_entries").select("*"),
            supabase.from("hardware_attachments").select("*"),
            supabase.from("categories").select("*"),
            supabase.from("team_members").select("*"),
          ]);
        const firstErr =
          clientsRes.error ||
          hardwareRes.error ||
          attachmentsRes.error ||
          categoriesRes.error ||
          teamRes.error;
        if (firstErr) throw new Error(firstErr.message);

        const payload = {
          exported_at: new Date().toISOString(),
          company: COMPANY_PROFILE.name,
          clients: clientsRes.data ?? [],
          hardware_entries: hardwareRes.data ?? [],
          hardware_attachments_metadata: attachmentsRes.data ?? [],
          categories: categoriesRes.data ?? [],
          team_members: teamRes.data ?? [],
        };
        downloadTextFile(
          JSON.stringify(payload, null, 2),
          `orbis-backup-${dateStamp}.json`,
          "application/json;charset=utf-8"
        );
        showToast("Downloaded backup JSON.");
      }
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader title="Settings" />

      {/* Team */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="mb-3.5 flex items-center gap-2.5">
          <Users className="h-4 w-4 shrink-0 text-neutral-700" />
          <h2 className="text-base font-semibold text-neutral-950">Team</h2>
        </div>

        <form onSubmit={handleAddMember} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newMemberName}
            onChange={(e) => setNewMemberName(e.target.value)}
            placeholder="Name"
            className="h-11 flex-1 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
          />
          <input
            type="tel"
            value={newMemberPhone}
            onChange={(e) => setNewMemberPhone(e.target.value)}
            placeholder="Phone (optional)"
            className="h-11 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:h-10 sm:w-44 sm:text-sm"
          />
          <button
            type="submit"
            disabled={addingMember}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 sm:h-10"
          >
            {addingMember ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add
          </button>
        </form>

        {teamMembers.length === 0 ? (
          <p className="text-sm text-neutral-500">No names added yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
            {teamMembers.map((member) => (
              <li
                key={member.id}
                className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-neutral-950">{member.name}</p>
                  {member.phone && (
                    <p className="text-xs text-neutral-500">{member.phone}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPendingDeleteMember(member)}
                  aria-label={`Remove ${member.name}`}
                  className="rounded-md p-1.5 text-neutral-400 hover:bg-red-50 hover:text-[#DC2626]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Categories */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="mb-3.5 flex items-center gap-2.5">
          <Tag className="h-4 w-4 shrink-0 text-neutral-700" />
          <h2 className="text-base font-semibold text-neutral-950">Categories</h2>
        </div>

        <form onSubmit={handleAddCategory} className="mb-4 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={newCategoryName}
            onChange={(e) => setNewCategoryName(e.target.value)}
            placeholder="New category"
            className="h-11 flex-1 rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none sm:h-10 sm:text-sm"
          />
          <button
            type="submit"
            disabled={addingCategory}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60 sm:h-10"
          >
            {addingCategory ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            Add
          </button>
        </form>

        {categories.length === 0 ? (
          <p className="text-sm text-neutral-500">No categories yet.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <span
                key={cat.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-neutral-50 py-1 pr-1.5 pl-3 text-xs font-medium text-neutral-900"
              >
                {cat.name}
                <button
                  type="button"
                  onClick={() => setPendingDeleteCategory(cat)}
                  aria-label={`Delete ${cat.name}`}
                  className="rounded-full p-0.5 text-neutral-400 hover:bg-red-100 hover:text-[#DC2626]"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Export */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="mb-3.5 flex items-center gap-2.5">
          <Download className="h-4 w-4 shrink-0 text-neutral-700" />
          <h2 className="text-base font-semibold text-neutral-950">Backup</h2>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("clients")}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-60"
          >
            {exporting === "clients" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Clients CSV
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("hardware")}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-60"
          >
            {exporting === "hardware" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Hardware CSV
          </button>
          <button
            type="button"
            disabled={Boolean(exporting)}
            onClick={() => handleExport("json")}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 disabled:opacity-60"
          >
            {exporting === "json" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Full Backup
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(pendingDeleteMember)}
        title="Remove member?"
        description={`Remove "${pendingDeleteMember?.name ?? ""}" from the list?`}
        confirmLabel="Remove"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDeleteMember}
        onClose={() => setPendingDeleteMember(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteCategory)}
        title="Delete category?"
        description={`Delete "${pendingDeleteCategory?.name ?? ""}"? Items stay safe.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleConfirmDeleteCategory}
        onClose={() => setPendingDeleteCategory(null)}
      />
    </div>
  );
}
