"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  FileText,
  HardDrive,
  Mail,
  MapPin,
  Paperclip,
  Pencil,
  Phone,
  Plus,
  Printer,
  Trash2,
  User,
} from "lucide-react";
import { deleteClientWithFiles } from "@/lib/data";
import { formatDisplayDate, formatInr, isImageMime, toTelHref } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Category, Client, HardwareEntry } from "@/lib/types";
import { cn, getReadableError } from "@/lib/utils";
import { ClientFormModal } from "./ClientFormModal";
import { ConfirmDialog } from "./ConfirmDialog";
import { EmptyState } from "./EmptyState";
import { PageHeader } from "./PageHeader";
import { useToast } from "./Toast";
import { WarrantyBadge } from "./WarrantyBadge";

interface ClientDetailClientProps {
  client: Client;
  entries: HardwareEntry[];
  categories: Category[];
  userEmail: string | null;
  onClientUpdated: (client: Client) => void;
  onClientDeleted: (clientId: string) => void;
}

export function ClientDetailClient({
  client,
  entries,
  categories,
  userEmail,
  onClientUpdated,
  onClientDeleted,
}: ClientDetailClientProps) {
  const router = useRouter();
  const { showToast } = useToast();

  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const usedCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of entries) {
      if (entry.category_id) ids.add(entry.category_id);
    }
    return ids;
  }, [entries]);

  const filterCategories = useMemo(
    () => categories.filter((cat) => usedCategoryIds.has(cat.id)),
    [categories, usedCategoryIds]
  );

  const hasUncategorized = useMemo(
    () => entries.some((entry) => !entry.category_id),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    if (selectedCategory === "all") return entries;
    if (selectedCategory === "uncategorized") {
      return entries.filter((entry) => !entry.category_id);
    }
    return entries.filter((entry) => entry.category_id === selectedCategory);
  }, [entries, selectedCategory]);

  const telHref = toTelHref(client.phone);

  async function handleDeleteClient() {
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteClientWithFiles(supabase, client.id);
      onClientDeleted(client.id);
      showToast(`Deleted "${client.name}".`);
      router.replace("/clients");
    } catch (err) {
      showToast(getReadableError(err), "error");
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  return (
    <div>
      <PageHeader
        title={client.name}
        backHref="/clients"
        backLabel="Clients"
        actions={
          <>
            <Link
              href={`/clients/${client.id}/print`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              <Printer className="h-4 w-4" />
              Print
            </Link>
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete client"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-[#DC2626] hover:border-red-200 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </>
        }
      />

      {/* Contact Info */}
      <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <InfoItem
            label="Contact"
            icon={<User className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
            value={client.contact_person || "—"}
          />
          <InfoItem
            label="Phone"
            icon={<Phone className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
            value={
              telHref && client.phone ? (
                <a href={telHref} className="hover:underline">
                  {client.phone}
                </a>
              ) : (
                client.phone || "—"
              )
            }
          />
          <InfoItem
            label="Email"
            icon={<Mail className="h-3.5 w-3.5 shrink-0 text-neutral-400" />}
            value={
              client.email ? (
                <a href={`mailto:${client.email}`} className="hover:underline">
                  {client.email}
                </a>
              ) : (
                "—"
              )
            }
          />
          <InfoItem
            label="GSTIN"
            value={
              <span className="font-mono">{client.gstin || "—"}</span>
            }
          />
        </div>

        {(client.address || client.notes) && (
          <div className="mt-4 grid grid-cols-1 gap-3.5 border-t border-neutral-100 pt-4 sm:grid-cols-2">
            {client.address && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Address
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-sm text-neutral-800 whitespace-pre-line">
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
                  <span>{client.address}</span>
                </p>
              </div>
            )}
            {client.notes && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                  Notes
                </p>
                <p className="mt-1 text-sm text-neutral-700 whitespace-pre-line">
                  {client.notes}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Hardware Header */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-neutral-950">
          Hardware ({entries.length})
        </h2>
        <Link
          href={`/hardware/new?clientId=${client.id}`}
          prefetch
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800 shrink-0"
        >
          <Plus className="h-4 w-4" />
          Add Hardware
        </Link>
      </div>

      {/* Category Filter Pills */}
      {entries.length > 0 && (filterCategories.length > 0 || hasUncategorized) && (
        <div className="mb-4 flex flex-wrap gap-1.5">
          <FilterPill
            active={selectedCategory === "all"}
            onClick={() => setSelectedCategory("all")}
          >
            All ({entries.length})
          </FilterPill>
          {filterCategories.map((cat) => {
            const count = entries.filter((e) => e.category_id === cat.id).length;
            return (
              <FilterPill
                key={cat.id}
                active={selectedCategory === cat.id}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name} ({count})
              </FilterPill>
            );
          })}
          {hasUncategorized && (
            <FilterPill
              active={selectedCategory === "uncategorized"}
              onClick={() => setSelectedCategory("uncategorized")}
            >
              Other ({entries.filter((e) => !e.category_id).length})
            </FilterPill>
          )}
        </div>
      )}

      {/* List */}
      {entries.length === 0 ? (
        <EmptyState
          icon={<HardDrive className="h-5 w-5" />}
          title="No hardware yet"
          description="Add hardware supplied to this client."
          action={
            <Link
              href={`/hardware/new?clientId=${client.id}`}
              className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Plus className="h-4 w-4" />
              Add Hardware
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredEntries.map((item) => {
            const attachments = item.hardware_attachments ?? [];
            const firstImage = attachments.find(
              (a) => a.file_type && isImageMime(a.file_type) && a.signed_url
            );
            const pdfCount = attachments.filter(
              (a) => a.file_type && !isImageMime(a.file_type)
            ).length;
            const photoCount = attachments.filter(
              (a) => a.file_type && isImageMime(a.file_type)
            ).length;
            const totalAttachments = attachments.length;

            return (
              <Link
                key={item.id}
                href={`/hardware/${item.id}`}
                prefetch
                className="flex flex-col gap-3.5 rounded-xl border border-neutral-200 bg-white p-4 transition hover:border-neutral-400 sm:flex-row sm:items-start"
              >
                <div className="h-20 w-full shrink-0 overflow-hidden rounded-lg border border-neutral-200 bg-neutral-50 sm:w-24">
                  {firstImage?.signed_url ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={firstImage.signed_url}
                      alt={item.title}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-neutral-400">
                      <HardDrive className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-base font-semibold text-neutral-950">
                          {item.title}
                        </h3>
                        <span className="rounded bg-neutral-100 px-2 py-0.5 text-xs font-semibold text-neutral-800">
                          ×{item.quantity}
                        </span>
                      </div>
                      <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-neutral-600">
                        {item.category && (
                          <span className="font-medium text-neutral-800">
                            {item.category.name}
                          </span>
                        )}
                        {(item.brand || item.model) && (
                          <span>
                            · {[item.brand, item.model].filter(Boolean).join(" ")}
                          </span>
                        )}
                        <span>· {formatDisplayDate(item.installed_date)}</span>
                        {item.installed_by && <span>· {item.installed_by}</span>}
                        {item.amount_inr !== null && item.amount_inr !== undefined && (
                          <span className="font-medium text-neutral-900">
                            · {formatInr(item.amount_inr)}
                          </span>
                        )}
                      </p>
                    </div>

                    <WarrantyBadge warrantyExpiry={item.warranty_expiry} />
                  </div>

                  {item.serial_numbers && (
                    <p className="mt-2 truncate font-mono text-xs text-neutral-600">
                      S/N: {item.serial_numbers.replace(/\s*\n\s*/g, ", ")}
                    </p>
                  )}

                  {(photoCount > 0 || pdfCount > 0 || (photoCount === 0 && pdfCount === 0 && totalAttachments > 0) || item.invoice_number) && (
                    <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-neutral-500">
                      {photoCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3.5 w-3.5" />
                          {photoCount} {photoCount === 1 ? "photo" : "photos"}
                        </span>
                      )}
                      {pdfCount > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <FileText className="h-3.5 w-3.5" />
                          {pdfCount} {pdfCount === 1 ? "PDF" : "PDFs"}
                        </span>
                      )}
                      {photoCount === 0 && pdfCount === 0 && totalAttachments > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Paperclip className="h-3.5 w-3.5" />
                          {totalAttachments} {totalAttachments === 1 ? "file" : "files"}
                        </span>
                      )}
                      {item.invoice_number && <span>Inv #{item.invoice_number}</span>}
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      )}

      <ClientFormModal
        open={editOpen}
        client={client}
        userEmail={userEmail}
        onClose={() => setEditOpen(false)}
        onSaved={(updated) => {
          onClientUpdated(updated);
          setEditOpen(false);
        }}
      />

      <ConfirmDialog
        open={deleteOpen}
        title={`Delete "${client.name}"?`}
        description={`Deletes this client and all ${entries.length} hardware record(s).`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDeleteClient}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}

function InfoItem({
  label,
  icon,
  value,
}: {
  label: string;
  icon?: React.ReactNode;
  value: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
        {label}
      </p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-sm font-medium text-neutral-950">
        {icon}
        <span className="truncate">{value}</span>
      </p>
    </div>
  );
}

function FilterPill({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1.5 text-xs font-medium transition whitespace-nowrap",
        active
          ? "border-neutral-950 bg-neutral-950 text-white"
          : "border-neutral-300 bg-white text-neutral-700 hover:border-neutral-500 hover:text-neutral-950"
      )}
    >
      {children}
    </button>
  );
}
