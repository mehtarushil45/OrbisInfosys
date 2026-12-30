"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  Building2,
  Camera,
  Check,
  Copy,
  Files,
  Loader2,
  Pencil,
  Trash2,
  Upload,
} from "lucide-react";
import { ACCEPTED_UPLOAD_EXTENSIONS } from "@/lib/constants";
import {
  createSignedUrlMap,
  deleteHardwareWithFiles,
  deleteSingleAttachment,
  uploadHardwareAttachments,
} from "@/lib/data";
import { formatDisplayDate, formatInr } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { HardwareAttachment, HardwareEntry } from "@/lib/types";
import { getReadableError } from "@/lib/utils";
import { AttachmentGallery } from "./AttachmentGallery";
import { ConfirmDialog } from "./ConfirmDialog";
import { PageHeader } from "./PageHeader";
import { StatusBadge } from "./StatusBadge";
import { useToast } from "./Toast";
import { WarrantyBadge } from "./WarrantyBadge";

interface HardwareDetailClientProps {
  entry: HardwareEntry;
  userEmail: string | null;
}

export function HardwareDetailClient({
  entry,
  userEmail,
}: HardwareDetailClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [attachments, setAttachments] = useState<HardwareAttachment[]>(
    entry.hardware_attachments ?? []
  );
  const [uploading, setUploading] = useState(false);
  const [copiedSerials, setCopiedSerials] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleQuickUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const supabase = createClient();
      const { uploaded, errors } = await uploadHardwareAttachments(
        supabase,
        entry.id,
        Array.from(fileList),
        userEmail
      );

      for (const err of errors) showToast(err, "error");

      if (uploaded.length > 0) {
        const signedMap = await createSignedUrlMap(
          supabase,
          uploaded.map((item) => item.file_path)
        );
        const enriched: HardwareAttachment[] = uploaded.map((item) => ({
          ...item,
          signed_url: signedMap.get(item.file_path) ?? null,
        }));
        setAttachments((current) => [...current, ...enriched]);
        showToast(
          `Uploaded ${uploaded.length} ${uploaded.length === 1 ? "file" : "files"}.`
        );
      }
    } catch (err) {
      showToast(getReadableError(err), "error");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteAttachment(attachment: HardwareAttachment) {
    const supabase = createClient();
    await deleteSingleAttachment(supabase, attachment);
    setAttachments((current) => current.filter((item) => item.id !== attachment.id));
    showToast(`Deleted "${attachment.file_name}".`);
  }

  async function handleDeleteEntry() {
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteHardwareWithFiles(supabase, entry.id);
      showToast(`Deleted "${entry.title}".`);
      router.push(entry.client ? `/clients/${entry.client.id}` : "/hardware");
      router.refresh();
    } catch (err) {
      showToast(getReadableError(err), "error");
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  async function handleCopySerials() {
    if (!entry.serial_numbers) return;
    try {
      await navigator.clipboard.writeText(entry.serial_numbers);
      setCopiedSerials(true);
      window.setTimeout(() => setCopiedSerials(false), 1800);
    } catch {
      showToast("Could not copy serial numbers.", "error");
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={entry.title}
        description={
          entry.client
            ? `Installed for ${entry.client.name}${entry.client.city ? ` (${entry.client.city})` : ""}`
            : undefined
        }
        backHref={entry.client ? `/clients/${entry.client.id}` : "/hardware"}
        backLabel={entry.client ? `Back to ${entry.client.name}` : "Back to All Hardware"}
        actions={
          <>
            <Link
              href={`/hardware/new?duplicateFrom=${entry.id}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50"
            >
              <Files className="h-4 w-4" />
              Duplicate
            </Link>
            <Link
              href={`/hardware/${entry.id}/edit`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete hardware record"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-[#DC2626] transition hover:border-red-200 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </>
        }
      />

      {/* Badges strip */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <StatusBadge status={entry.status} />
        <WarrantyBadge warrantyExpiry={entry.warranty_expiry} showWhenNone />
        {entry.category && (
          <span className="inline-flex items-center rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-medium text-neutral-800">
            {entry.category.name}
          </span>
        )}
        <span className="inline-flex items-center rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-neutral-900">
          Qty: {entry.quantity}
        </span>
      </div>

      {/* Main Specifications */}
      <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
        <h2 className="mb-4 text-base font-semibold text-neutral-950">
          Hardware Details
        </h2>

        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Client Company
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {entry.client ? (
                <Link
                  href={`/clients/${entry.client.id}`}
                  className="inline-flex items-center gap-1.5 hover:underline"
                >
                  <Building2 className="h-4 w-4 text-neutral-400" />
                  {entry.client.name}
                </Link>
              ) : (
                "—"
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Brand / Model
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {[entry.brand, entry.model].filter(Boolean).join(" · ") || "—"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Quantity
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">{entry.quantity}</dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Installed Date
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {formatDisplayDate(entry.installed_date)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Warranty Expiry
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {formatDisplayDate(entry.warranty_expiry)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Installed By
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {entry.installed_by || "—"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Invoice / Challan #
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {entry.invoice_number || "—"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Amount (INR)
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {formatInr(entry.amount_inr)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Last Updated
            </dt>
            <dd className="mt-1 text-neutral-700">
              {formatDisplayDate(entry.updated_at)}
            </dd>
          </div>
        </dl>

        {entry.serial_numbers && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
                Serial Number(s) / Device ID
              </p>
              <button
                type="button"
                onClick={handleCopySerials}
                className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-white px-2.5 py-1 text-xs font-medium text-neutral-800 transition hover:bg-neutral-50"
              >
                {copiedSerials ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-900">
              {entry.serial_numbers}
            </pre>
          </div>
        )}

        {entry.notes && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-neutral-500">
              Installation Notes / Location
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-800">
              {entry.notes}
            </p>
          </div>
        )}
      </section>

      {/* Attachments */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-neutral-950">
              Photos &amp; Documents
            </h2>
            <p className="text-xs text-neutral-500">
              JPG, PNG, WebP, or PDF up to 10 MB each.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_UPLOAD_EXTENSIONS}
              onChange={(e) => {
                void handleQuickUpload(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => {
                void handleQuickUpload(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-60 sm:hidden"
            >
              <Camera className="h-3.5 w-3.5" />
              Take Photo
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploading ? "Uploading..." : "Upload More"}
            </button>
          </div>
        </div>

        <AttachmentGallery
          attachments={attachments}
          onDelete={handleDeleteAttachment}
        />
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete Hardware Record?"
        description={`This permanently removes "${entry.title}" and all ${attachments.length} uploaded file(s). This cannot be undone.`}
        confirmLabel="Delete Record"
        destructive
        loading={deleting}
        onConfirm={handleDeleteEntry}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
