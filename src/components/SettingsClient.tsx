"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2, LogOut, Plus, Tag, Trash2, UserCircle2 } from "lucide-react";
import { COMPANY_PROFILE } from "@/lib/constants";
import { buildCsv, toLocalIsoDate } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Category, Client, ClientWithSummary, HardwareEntry } from "@/lib/types";
import { downloadTextFile, getReadableError } from "@/lib/utils";
import { categorySchema, getFirstZodError } from "@/lib/validators";
import { ConfirmDialog } from "./ConfirmDialog";
import {
  buildActivityDates,
  createInitialDateFilter,
  DateFilterPicker,
  isIsoInRange,
  resolveDateFilter,
  type DateFilterValue,
} from "./DateFilterPicker";
import { InstallAppCard } from "./InstallAppCard";
import { PageHeader } from "./PageHeader";
import { useToast } from "./Toast";

interface SettingsClientProps {
  categories: Category[];
  clients: ClientWithSummary[];
  hardware: HardwareEntry[];
  userEmail: string | null;
  onCategoryAdded: (category: Category) => void;
  onCategoryRemoved: (categoryId: string) => void;
}

export function SettingsClient({
  categories,
  clients,
  hardware,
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

  const [backupDateFilter, setBackupDateFilter] = useState<DateFilterValue>(() =>
    createInitialDateFilter("all")
  );
  const [exporting, setExporting] = useState<"clients" | "hardware" | "json" | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const activityDates = useMemo(
    () => buildActivityDates(clients, hardware),
    [clients, hardware]
  );

  const resolvedBackupFilter = useMemo(
    () => resolveDateFilter(backupDateFilter),
    [backupDateFilter]
  );

  const isDateFiltered =
    resolvedBackupFilter.startIso !== null || resolvedBackupFilter.endIso !== null;

  const backupCounts = useMemo(() => {
    const filteredHw = isDateFiltered
      ? hardware.filter((h) =>
          isIsoInRange(
            toLocalIsoDate(h.installed_date),
            resolvedBackupFilter.startIso,
            resolvedBackupFilter.endIso
          )
        )
      : hardware;
    const hwClientIds = new Set(filteredHw.map((h) => h.client_id));
    const filteredClients = isDateFiltered
      ? clients.filter(
          (c) =>
            isIsoInRange(
              toLocalIsoDate(c.created_at),
              resolvedBackupFilter.startIso,
              resolvedBackupFilter.endIso
            ) || hwClientIds.has(c.id)
        )
      : clients;
    return {
      clients: filteredClients.length,
      hardware: filteredHw.length,
    };
  }, [clients, hardware, isDateFiltered, resolvedBackupFilter.startIso, resolvedBackupFilter.endIso]);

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
      const { startIso, endIso, fileSuffix, label } = resolvedBackupFilter;
      const filtering = startIso !== null || endIso !== null;

      if (kind === "clients") {
        const [clientsRes, hwIdsRes] = await Promise.all([
          supabase.from("clients").select("*").order("name", { ascending: true }),
          filtering
            ? supabase.from("hardware_entries").select("client_id, installed_date")
            : Promise.resolve({ data: null, error: null }),
        ]);
        if (clientsRes.error) throw new Error(clientsRes.error.message);
        if (hwIdsRes.error) throw new Error(hwIdsRes.error.message);

        const hwClientIds = new Set<string>();
        if (filtering && hwIdsRes.data) {
          for (const row of hwIdsRes.data as Array<{
            client_id: string;
            installed_date: string;
          }>) {
            if (isIsoInRange(toLocalIsoDate(row.installed_date), startIso, endIso)) {
              hwClientIds.add(row.client_id);
            }
          }
        }

        const rows = ((clientsRes.data ?? []) as Client[]).filter((row) =>
          filtering
            ? isIsoInRange(toLocalIsoDate(row.created_at), startIso, endIso) ||
              hwClientIds.has(row.id)
            : true
        );

        if (filtering && rows.length === 0) {
          showToast("No clients found for this date.", "error");
          return;
        }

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
          rows.map((row) => [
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
        downloadTextFile(csv, `orbis-clients-${fileSuffix}.csv`, "text/csv;charset=utf-8");
        showToast(
          filtering
            ? `Downloaded ${rows.length} client(s) for ${label}.`
            : "Downloaded clients CSV."
        );
      } else if (kind === "hardware") {
        const { data, error } = await supabase
          .from("hardware_entries")
          .select("*, client:clients(name), category:categories(name)")
          .order("installed_date", { ascending: false });
        if (error) throw new Error(error.message);

        const rows = ((data ?? []) as Array<
          Omit<HardwareEntry, "client" | "category"> & {
            client: { name: string } | { name: string }[] | null;
            category: { name: string } | { name: string }[] | null;
          }
        >).filter((raw) =>
          filtering
            ? isIsoInRange(toLocalIsoDate(raw.installed_date), startIso, endIso)
            : true
        );

        if (filtering && rows.length === 0) {
          showToast("No hardware found for this date.", "error");
          return;
        }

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
          rows.map((raw) => {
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
        downloadTextFile(csv, `orbis-hardware-${fileSuffix}.csv`, "text/csv;charset=utf-8");
        showToast(
          filtering
            ? `Downloaded ${rows.length} hardware item(s) for ${label}.`
            : "Downloaded hardware CSV."
        );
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

        const allHardware = (hardwareRes.data ?? []) as HardwareEntry[];
        const filteredHardware = filtering
          ? allHardware.filter((row) =>
              isIsoInRange(toLocalIsoDate(row.installed_date), startIso, endIso)
            )
          : allHardware;
        const hwIds = new Set(filteredHardware.map((row) => row.id));
        const hwClientIds = new Set(filteredHardware.map((row) => row.client_id));

        const allClients = (clientsRes.data ?? []) as Client[];
        const filteredClients = filtering
          ? allClients.filter(
              (row) =>
                isIsoInRange(toLocalIsoDate(row.created_at), startIso, endIso) ||
                hwClientIds.has(row.id)
            )
          : allClients;

        const filteredAttachments = filtering
          ? ((attachmentsRes.data ?? []) as Array<{ hardware_id: string }>).filter((row) =>
              hwIds.has(row.hardware_id)
            )
          : attachmentsRes.data ?? [];

        if (
          filtering &&
          filteredClients.length === 0 &&
          filteredHardware.length === 0
        ) {
          showToast("No records found for this date.", "error");
          return;
        }

        const payload = {
          exported_at: new Date().toISOString(),
          company: COMPANY_PROFILE.name,
          date_filter: filtering ? { start: startIso, end: endIso, label } : null,
          clients: filteredClients,
          hardware_entries: filteredHardware,
          hardware_attachments_metadata: filteredAttachments,
          categories: categoriesRes.data ?? [],
          team_members: teamRes.data ?? [],
        };
        downloadTextFile(
          JSON.stringify(payload, null, 2),
          `orbis-backup-${fileSuffix}.json`,
          "application/json;charset=utf-8"
        );
        showToast(
          filtering
            ? `Downloaded backup for ${label}.`
            : "Downloaded backup JSON."
        );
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
      <section className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5">
        <div className="flex items-center gap-2.5">
          <Download className="h-4 w-4 shrink-0 text-neutral-700" />
          <h2 className="text-base font-semibold text-neutral-950">Backup</h2>
        </div>

        <DateFilterPicker
          value={backupDateFilter}
          onChange={setBackupDateFilter}
          activityDates={activityDates}
          idPrefix="backup"
        />

        <p className="text-xs font-medium text-neutral-600">
          {isDateFiltered
            ? `Selected: ${backupCounts.clients} ${backupCounts.clients === 1 ? "client" : "clients"} · ${backupCounts.hardware} hardware ${backupCounts.hardware === 1 ? "item" : "items"}`
            : `All records: ${backupCounts.clients} ${backupCounts.clients === 1 ? "client" : "clients"} · ${backupCounts.hardware} hardware ${backupCounts.hardware === 1 ? "item" : "items"}`}
        </p>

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
            {isDateFiltered ? "Filtered Backup" : "Full Backup"}
          </button>
        </div>
      </section>

      {/* Mobile App (PWA) */}
      <InstallAppCard />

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
