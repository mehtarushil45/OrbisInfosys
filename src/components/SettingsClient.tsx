"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, LogOut, Plus, Tag, Trash2, UserCircle2 } from "lucide-react";
import { COMPANY_PROFILE } from "@/lib/constants";
import { buildCsv, getTodayIsoDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Category, Client, HardwareEntry } from "@/lib/types";
import { downloadTextFile, getReadableError } from "@/lib/utils";
import { categorySchema, getFirstZodError } from "@/lib/validators";
import { ConfirmDialog } from "./ConfirmDialog";
import { PageHeader } from "./PageHeader";
import { useToast } from "./Toast";

interface SettingsClientProps {
  categories: Category[];
  userEmail: string | null;
  onCategoryAdded: (category: Category) => void;
  onCategoryRemoved: (categoryId: string) => void;
}

export function SettingsClient({
  categories,
  userEmail,
  onCategoryAdded,
  onCategoryRemoved,
}: SettingsClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingCategory, setAddingCategory] = useState(false);

  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [exporting, setExporting] = useState<"clients" | "hardware" | "json" | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      router.replace("/login");
    } catch {
      showToast("Could not sign out. Try again.", "error");
      setSigningOut(false);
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

      {/* Account */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5">
        <div className="mb-3.5 flex items-center gap-2.5">
          <UserCircle2 className="h-4 w-4 shrink-0 text-neutral-700" />
          <h2 className="text-base font-semibold text-neutral-950">Account</h2>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            className={userEmail ? "truncate text-sm text-neutral-700" : "text-sm text-neutral-500"}
            title={userEmail ?? undefined}
          >
            {userEmail || "Signed in"}
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            disabled={signingOut}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-60 sm:h-10"
          >
            {signingOut ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogOut className="h-4 w-4 shrink-0" />
            )}
            Sign Out
          </button>
        </div>
      </section>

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
