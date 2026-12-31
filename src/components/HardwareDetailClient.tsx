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
  ScanText,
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
import { SerialScannerModal, type SaveSerialResult } from "./SerialScannerModal";
import { useToast } from "./Toast";
import { WarrantyBadge } from "./WarrantyBadge";

interface HardwareDetailClientProps {
  entry: HardwareEntry;
  loadingAttachments?: boolean;
  userEmail: string | null;
  onDeleted: (hardwareId: string) => void;
  onSerialsUpdated: (serialNumbers: string) => void;
  onAttachmentsChanged: (next: HardwareAttachment[]) => void;
}

export function HardwareDetailClient({
  entry,
  loadingAttachments = false,
  userEmail,
  onDeleted,
  onSerialsUpdated,
  onAttachmentsChanged,
}: HardwareDetailClientProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const attachments = entry.hardware_attachments ?? [];
  const [uploading, setUploading] = useState(false);
  const [copiedSerials, setCopiedSerials] = useState(false);
  const [scanOpen, setScanOpen] = useState(false);
  const [savingSerials, setSavingSerials] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleScannedSerials(incomingSerials: string[]): Promise<SaveSerialResult> {
    if (incomingSerials.length === 0) {
      return { ok: false, error: "Enter a serial number." };
    }

    const existing = (entry.serial_numbers ?? "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    const seen = new Set(existing.map((s) => s.toUpperCase()));
    let added = 0;

    for (const raw of incomingSerials) {
      const value = raw.trim();
      if (!value) continue;
      const key = value.toUpperCase();
      if (seen.has(key)) {
        return { ok: false, duplicate: true, error: "Already scanned" };
      }
      existing.push(value);
      seen.add(key);
      added += 1;
    }

    if (added === 0) {
      return { ok: false, error: "Enter a serial number." };
    }

    const updatedText = existing.join("\n");
    setSavingSerials(true);
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("hardware_entries")
        .update({ serial_numbers: updatedText })
        .eq("id", entry.id);

      if (error) {
        return { ok: false, error: error.message };
      }
      onSerialsUpdated(updatedText);
      showToast(`Saved ${added} serial ${added === 1 ? "number" : "numbers"}.`);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: getReadableError(err) };
    } finally {
      setSavingSerials(false);
    }
  }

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
        onAttachmentsChanged([...attachments, ...enriched]);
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
    onAttachmentsChanged(attachments.filter((item) => item.id !== attachment.id));
    showToast("File deleted.");
  }

  async function handleDeleteEntry() {
    setDeleting(true);
    try {
      const supabase = createClient();
      await deleteHardwareWithFiles(supabase, entry.id);
      onDeleted(entry.id);
      showToast("Deleted.");
      router.replace(entry.client ? `/clients/${entry.client.id}` : "/hardware");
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
      showToast("Could not copy.", "error");
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title={entry.title}
        backHref={entry.client ? `/clients/${entry.client.id}` : "/hardware"}
        backLabel={entry.client ? entry.client.name : "Hardware"}
        actions={
          <>
            <Link
              href={`/hardware/new?duplicateFrom=${entry.id}`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
            >
              <Files className="h-4 w-4" />
              Duplicate
            </Link>
            <Link
              href={`/hardware/${entry.id}/edit`}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-neutral-950 px-4 text-sm font-semibold text-white hover:bg-neutral-800"
            >
              <Pencil className="h-4 w-4" />
              Edit
            </Link>
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              aria-label="Delete"
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-sm font-medium text-[#DC2626] hover:border-red-200 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </>
        }
      />

      {/* Badges */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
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

      {/* Specs */}
      <section className="mb-6 rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Client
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
              Date
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {formatDisplayDate(entry.installed_date)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Warranty
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {formatDisplayDate(entry.warranty_expiry)}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Added By
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {entry.installed_by || "—"}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Invoice / Amount
            </dt>
            <dd className="mt-1 font-medium text-neutral-950">
              {[
                entry.invoice_number,
                entry.amount_inr !== null && entry.amount_inr !== undefined
                  ? formatInr(entry.amount_inr)
                  : null,
              ]
                .filter(Boolean)
                .join(" · ") || "—"}
            </dd>
          </div>
        </dl>

        <div className="mt-5 border-t border-neutral-100 pt-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-neutral-500">
              Serial Numbers
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={savingSerials}
                onClick={() => setScanOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-neutral-950 px-3 text-xs font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60"
              >
                {savingSerials ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ScanText className="h-3.5 w-3.5" />
                )}
                {savingSerials ? "Saving..." : "Scan Serial"}
              </button>
              {entry.serial_numbers && (
                <button
                  type="button"
                  onClick={handleCopySerials}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-neutral-200 bg-white px-2.5 text-xs font-medium text-neutral-800 hover:bg-neutral-50"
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
              )}
            </div>
          </div>
          {entry.serial_numbers ? (
            <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-lg border border-neutral-200 bg-neutral-50 p-3 font-mono text-xs text-neutral-900">
              {entry.serial_numbers}
            </pre>
          ) : (
            <p className="text-sm text-neutral-500">No serial numbers yet.</p>
          )}
        </div>

        {entry.notes && (
          <div className="mt-5 border-t border-neutral-100 pt-4">
            <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-neutral-500">
              Notes
            </p>
            <p className="whitespace-pre-line text-sm leading-relaxed text-neutral-800">
              {entry.notes}
            </p>
          </div>
        )}
      </section>

      {/* Files */}
      <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-neutral-950">Photos &amp; PDFs</h2>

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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-900 sm:hidden"
            >
              <Camera className="h-3.5 w-3.5" />
              Photo
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-xs font-medium text-neutral-900 hover:bg-neutral-50 disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              {uploading ? "Uploading..." : "Upload"}
            </button>
          </div>
        </div>

        {loadingAttachments ? (
          <div className="h-24 rounded-lg bg-neutral-100 animate-pulse" />
        ) : (
          <AttachmentGallery
            attachments={attachments}
            onDelete={handleDeleteAttachment}
          />
        )}
      </section>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete record?"
        description={`Deletes "${entry.title}" and its uploaded files.`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDeleteEntry}
        onClose={() => setDeleteOpen(false)}
      />

      <SerialScannerModal
        open={scanOpen}
        knownModel={entry.model}
        existingSerials={[entry.serial_numbers]}
        onClose={() => setScanOpen(false)}
        onSaveSerials={(serials) => handleScannedSerials(serials)}
      />
    </div>
  );
}
