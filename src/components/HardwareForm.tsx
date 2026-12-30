"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Camera,
  FileText,
  Info,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ACCEPTED_UPLOAD_EXTENSIONS,
  HARDWARE_STATUS_OPTIONS,
  type HardwareStatus,
} from "@/lib/constants";
import { uploadHardwareAttachments } from "@/lib/data";
import { formatFileSize, getTodayIsoDate, isImageMime } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";
import type { Category, Client, HardwareEntry, TeamMember } from "@/lib/types";
import { getReadableError } from "@/lib/utils";
import {
  getFieldErrors,
  hardwareSchema,
  validateUploadFile,
} from "@/lib/validators";
import { ClientFormModal } from "./ClientFormModal";
import { OcrScannerCard, type AppliedScanValues } from "./OcrScannerCard";
import { useToast } from "./Toast";
import { parseHardwareScanResult, type DecodedBarcode } from "@/lib/ocr-parser";

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string | null;
}

interface HardwareFormProps {
  mode: "create" | "edit";
  clients: Pick<Client, "id" | "name" | "city">[];
  categories: Category[];
  teamMembers: TeamMember[];
  userEmail: string | null;
  initialEntry?: HardwareEntry | null;
  preselectedClientId?: string;
}

export function HardwareForm({
  mode,
  clients: initialClients,
  categories,
  teamMembers,
  userEmail,
  initialEntry,
  preselectedClientId,
}: HardwareFormProps) {
  const router = useRouter();
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const [clientOptions, setClientOptions] = useState(initialClients);
  const [newClientOpen, setNewClientOpen] = useState(false);

  const defaultClientId =
    initialEntry?.client_id ??
    (preselectedClientId && initialClients.some((c) => c.id === preselectedClientId)
      ? preselectedClientId
      : initialClients[0]?.id ?? "");

  const [clientId, setClientId] = useState(defaultClientId);
  const [categoryId, setCategoryId] = useState(initialEntry?.category_id ?? "");
  const [title, setTitle] = useState(initialEntry?.title ?? "");
  const [quantity, setQuantity] = useState(String(initialEntry?.quantity ?? 1));
  const [brand, setBrand] = useState(initialEntry?.brand ?? "");
  const [model, setModel] = useState(initialEntry?.model ?? "");
  const [serialNumbers, setSerialNumbers] = useState(
    initialEntry?.serial_numbers ?? ""
  );
  const [installedDate, setInstalledDate] = useState(
    mode === "edit" && initialEntry?.installed_date
      ? initialEntry.installed_date
      : getTodayIsoDate()
  );
  const [warrantyExpiry, setWarrantyExpiry] = useState(
    initialEntry?.warranty_expiry ?? ""
  );
  const [status, setStatus] = useState<HardwareStatus>(
    initialEntry?.status ?? "active"
  );
  const [installedBy, setInstalledBy] = useState(initialEntry?.installed_by ?? "");
  const [invoiceNumber, setInvoiceNumber] = useState(
    initialEntry?.invoice_number ?? ""
  );
  const [amountInr, setAmountInr] = useState(
    initialEntry?.amount_inr !== null && initialEntry?.amount_inr !== undefined
      ? String(initialEntry.amount_inr)
      : ""
  );
  const [notes, setNotes] = useState(initialEntry?.notes ?? "");

  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [savingLabel, setSavingLabel] = useState<string | null>(null);

  const previewUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
    };
  }, []);

  function enqueueFiles(fileList: FileList | File[]) {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const accepted: QueuedFile[] = [];
    for (const file of incoming) {
      const error = validateUploadFile(file);
      if (error) {
        showToast(error, "error");
        continue;
      }
      const previewUrl = isImageMime(file.type) ? URL.createObjectURL(file) : null;
      if (previewUrl) previewUrlsRef.current.push(previewUrl);
      accepted.push({
        id: `${file.name}-${file.size}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        file,
        previewUrl,
      });
    }

    if (accepted.length > 0) {
      setQueuedFiles((current) => [...current, ...accepted]);
    }
  }

  function removeQueuedFile(id: string) {
    setQueuedFiles((current) => {
      const target = current.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return current.filter((item) => item.id !== id);
    });
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsed = hardwareSchema.safeParse({
      client_id: clientId,
      category_id: categoryId,
      title,
      quantity,
      brand,
      model,
      serial_numbers: serialNumbers,
      installed_date: installedDate,
      warranty_expiry: warrantyExpiry,
      status,
      installed_by: installedBy,
      invoice_number: invoiceNumber,
      amount_inr: amountInr,
      notes,
    });

    if (!parsed.success) {
      setErrors(getFieldErrors(parsed.error));
      setFormError("Please fix the highlighted fields before saving.");
      return;
    }

    setErrors({});
    setSavingLabel(mode === "edit" ? "Saving changes..." : "Saving hardware...");

    try {
      const supabase = createClient();
      let savedId: string;

      if (mode === "edit" && initialEntry) {
        const { data, error } = await supabase
          .from("hardware_entries")
          .update(parsed.data)
          .eq("id", initialEntry.id)
          .select("id")
          .single();

        if (error || !data) {
          throw new Error(error?.message ?? "Could not update hardware entry.");
        }
        savedId = data.id as string;
      } else {
        const { data, error } = await supabase
          .from("hardware_entries")
          .insert({
            ...parsed.data,
            created_by_email: userEmail,
          })
          .select("id")
          .single();

        if (error || !data) {
          throw new Error(error?.message ?? "Could not save hardware entry.");
        }
        savedId = data.id as string;
      }

      if (queuedFiles.length > 0) {
        setSavingLabel(
          `Uploading ${queuedFiles.length} ${queuedFiles.length === 1 ? "file" : "files"}...`
        );
        const { errors: uploadErrors } = await uploadHardwareAttachments(
          supabase,
          savedId,
          queuedFiles.map((item) => item.file),
          userEmail
        );
        if (uploadErrors.length > 0) {
          showToast(
            `Saved record, but ${uploadErrors.length} file(s) failed to upload.`,
            "error"
          );
        } else {
          showToast(
            mode === "edit"
              ? "Hardware entry and new files saved."
              : "Hardware entry and files saved."
          );
        }
      } else {
        showToast(mode === "edit" ? "Hardware entry updated." : "Hardware entry saved.");
      }

      router.push(`/hardware/${savedId}`);
      router.refresh();
    } catch (err) {
      setFormError(getReadableError(err));
      setSavingLabel(null);
    }
  }

  function handleApplyScan(values: AppliedScanValues) {
    if (values.title) setTitle(values.title);
    if (values.categoryId) setCategoryId(values.categoryId);
    if (values.brand) setBrand(values.brand);
    if (values.model) setModel(values.model);
    if (values.quantity) setQuantity(values.quantity);
    if (values.installedDate) setInstalledDate(values.installedDate);
    if (values.warrantyExpiry) setWarrantyExpiry(values.warrantyExpiry);
    if (values.invoiceNumber) setInvoiceNumber(values.invoiceNumber);
    if (values.amountInr) setAmountInr(values.amountInr);
    if (values.serialNumbers) {
      setSerialNumbers((current) => {
        const existing = current
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const incoming = values.serialNumbers!
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const seen = new Set(existing.map((s) => s.toUpperCase()));
        for (const item of incoming) {
          if (!seen.has(item.toUpperCase())) {
            existing.push(item);
            seen.add(item.toUpperCase());
          }
        }
        return existing.join("\n");
      });
    }
    if (values.attachFile) {
      enqueueFiles([values.attachFile]);
    }
    setErrors({});
    showToast("Scanned details filled into the form. Review and save!");
  }

  function handleApplyLiveBarcodes(barcodes: DecodedBarcode[]) {
    const parsed = parseHardwareScanResult("", categories, barcodes);
    const incomingSerials = parsed.serialNumbers
      ? parsed.serialNumbers.split(/\r?\n/).filter(Boolean)
      : barcodes.map((b) => b.value);

    setSerialNumbers((current) => {
      const existing = current
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const seen = new Set(existing.map((s) => s.toUpperCase()));
      for (const s of incomingSerials) {
        if (!seen.has(s.toUpperCase())) {
          existing.push(s);
          seen.add(s.toUpperCase());
        }
      }
      return existing.join("\n");
    });

    if (parsed.model && !model) setModel(parsed.model);
    if (parsed.brand && !brand) setBrand(parsed.brand);
    if (parsed.title && !title) setTitle(parsed.title);
    if (parsed.suggestedCategoryId && !categoryId) {
      setCategoryId(parsed.suggestedCategoryId);
    }

    // If user scanned multiple hardware boxes and qty is still 1, offer smart match
    if (barcodes.length > 1 && quantity === "1") {
      setQuantity(String(barcodes.length));
    }

    showToast(
      `Added ${incomingSerials.length} exact barcode ${
        incomingSerials.length === 1 ? "serial" : "serials"
      }!`
    );
  }

  const isSaving = Boolean(savingLabel);

  return (
    <>
      <div className="space-y-6">
        <OcrScannerCard
          categories={categories}
          onApply={handleApplyScan}
          onApplyBarcodesOnly={handleApplyLiveBarcodes}
        />

      <form onSubmit={handleSubmit} className="space-y-6">
        {formError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
            {formError}
          </div>
        )}

        {/* Section 1: Client & Item */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-neutral-950">
            Client &amp; Item Details
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                <label htmlFor="hw-client" className="text-sm font-medium text-neutral-900">
                  Client Company <span className="text-[#DC2626]">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setNewClientOpen(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-neutral-300 bg-white px-2.5 py-1 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Client
                </button>
              </div>
              {clientOptions.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setNewClientOpen(true)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-dashed border-neutral-400 bg-neutral-50 px-4 text-sm font-medium text-neutral-900 transition hover:bg-neutral-100"
                >
                  <Plus className="h-4 w-4" />
                  Add your first client company to continue
                </button>
              ) : (
                <select
                  id="hw-client"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
                >
                  <option value="">Select a client...</option>
                  {clientOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.city ? ` — ${c.city}` : ""}
                    </option>
                  ))}
                </select>
              )}
              {errors.client_id && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.client_id}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="hw-title" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Hardware / Item Name <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="hw-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Hikvision 8-Ch DVR + 4 Dome Cameras"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.title && <p className="mt-1 text-xs text-[#DC2626]">{errors.title}</p>}
            </div>

            <div>
              <label htmlFor="hw-category" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Category
              </label>
              <select
                id="hw-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hw-qty" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Quantity <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="hw-qty"
                type="number"
                min={1}
                step={1}
                inputMode="numeric"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.quantity && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.quantity}</p>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Equipment & Warranty */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-neutral-950">
            Specifications, Dates &amp; Status
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="hw-brand" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Brand
              </label>
              <input
                id="hw-brand"
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g., Hikvision, TP-Link, Dell, HP"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="hw-model" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Model Number
              </label>
              <input
                id="hw-model"
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Optional"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="hw-serials" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Serial Number(s) / Device ID
              </label>
              <textarea
                id="hw-serials"
                rows={2}
                value={serialNumbers}
                onChange={(e) => setSerialNumbers(e.target.value)}
                placeholder="One per line or comma-separated (helps with warranty claims later)"
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 font-mono text-base text-neutral-950 placeholder:font-sans placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:py-2 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="hw-installed" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Installed / Supplied Date <span className="text-[#DC2626]">*</span>
              </label>
              <input
                id="hw-installed"
                type="date"
                value={installedDate}
                onChange={(e) => setInstalledDate(e.target.value)}
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.installed_date && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.installed_date}</p>
              )}
            </div>

            <div>
              <label htmlFor="hw-warranty" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Warranty Expiry Date <span className="font-normal text-neutral-500">(Optional)</span>
              </label>
              <input
                id="hw-warranty"
                type="date"
                value={warrantyExpiry}
                onChange={(e) => setWarrantyExpiry(e.target.value)}
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.warranty_expiry && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.warranty_expiry}</p>
              )}
            </div>

            <div>
              <label htmlFor="hw-status" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Status
              </label>
              <select
                id="hw-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as HardwareStatus)}
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              >
                {HARDWARE_STATUS_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="hw-tech" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Installed By
              </label>
              <input
                id="hw-tech"
                type="text"
                list="team-member-suggestions"
                value={installedBy}
                onChange={(e) => setInstalledBy(e.target.value)}
                placeholder="Team member name"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {teamMembers.length > 0 && (
                <datalist id="team-member-suggestions">
                  {teamMembers
                    .filter((member) => member.is_active)
                    .map((member) => (
                      <option key={member.id} value={member.name} />
                    ))}
                </datalist>
              )}
              {teamMembers.filter((m) => m.is_active).length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {teamMembers
                    .filter((member) => member.is_active)
                    .slice(0, 6)
                    .map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        onClick={() => setInstalledBy(member.name)}
                        className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-xs font-medium text-neutral-700 transition hover:border-neutral-400 hover:text-neutral-950"
                      >
                        {member.name}
                      </button>
                    ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Section 3: Optional Billing & Notes */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="mb-4 text-base font-semibold text-neutral-950">
            Billing Reference &amp; Notes <span className="text-sm font-normal text-neutral-500">(Optional)</span>
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="hw-invoice" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Invoice / Challan Number
              </label>
              <input
                id="hw-invoice"
                type="text"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Optional"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="hw-amount" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Amount (₹)
              </label>
              <input
                id="hw-amount"
                type="text"
                inputMode="decimal"
                value={amountInr}
                onChange={(e) => setAmountInr(e.target.value)}
                placeholder="Optional, e.g., 18500"
                className="h-11 w-full rounded-lg border border-neutral-300 bg-white px-3 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:h-10 sm:text-sm"
              />
              {errors.amount_inr && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.amount_inr}</p>
              )}
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="hw-notes" className="mb-1.5 block text-sm font-medium text-neutral-900">
                Installation Notes / Location
              </label>
              <textarea
                id="hw-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g., 2 cameras at main gate, 2 inside reception. DVR placed in 1st floor rack."
                className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-base text-neutral-950 placeholder:text-neutral-400 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:py-2 sm:text-sm"
              />
              <p className="mt-1.5 flex items-start gap-1.5 text-xs text-neutral-500">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Avoid saving raw DVR/Wi-Fi passwords here—note device location, IP/port, or contact reference instead.
                </span>
              </p>
            </div>
          </div>
        </section>

        {/* Section 4: Photos & PDF Uploads */}
        <section className="rounded-xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="mb-1 text-base font-semibold text-neutral-950">
            {mode === "edit" ? "Add More Photos / Documents" : "Photos & Documents"}{" "}
            <span className="text-sm font-normal text-neutral-500">(Optional)</span>
          </h2>
          <p className="mb-4 text-sm text-neutral-600">
            Upload site photos, serial-number stickers, or invoice PDFs (JPG, PNG, WebP, or PDF, up to 10 MB each).
          </p>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              enqueueFiles(e.dataTransfer.files);
            }}
            className={`rounded-xl border border-dashed p-5 text-center transition ${
              dragActive
                ? "border-neutral-950 bg-neutral-100"
                : "border-neutral-300 bg-neutral-50"
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_UPLOAD_EXTENSIONS}
              onChange={(e) => {
                if (e.target.files) enqueueFiles(e.target.files);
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
                if (e.target.files) enqueueFiles(e.target.files);
                e.target.value = "";
              }}
              className="hidden"
            />

            <Upload className="mx-auto mb-2 h-6 w-6 text-neutral-500" />
            <p className="text-sm font-medium text-neutral-900">
              Drag and drop files here, or choose below
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50"
              >
                <Upload className="h-4 w-4" />
                Choose Files
              </button>
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 sm:hidden"
              >
                <Camera className="h-4 w-4" />
                Take Photo
              </button>
            </div>
          </div>

          {queuedFiles.length > 0 && (
            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {queuedFiles.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-lg border border-neutral-200 bg-white p-2.5"
                >
                  {item.previewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="h-12 w-12 shrink-0 rounded-md border border-neutral-200 object-cover"
                    />
                  ) : (
                    <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-neutral-200 bg-neutral-50 text-neutral-700">
                      <FileText className="h-5 w-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-neutral-950">
                      {item.file.name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      {formatFileSize(item.file.size)} · Ready to upload
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeQueuedFile(item.id)}
                    aria-label={`Remove ${item.file.name}`}
                    className="rounded-md p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Actions */}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => router.back()}
            disabled={isSaving}
            className="inline-flex h-11 items-center justify-center rounded-lg border border-neutral-300 bg-white px-5 text-sm font-medium text-neutral-900 transition hover:bg-neutral-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-6 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60 sm:h-11 sm:rounded-lg"
          >
            {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
            {savingLabel ?? (mode === "edit" ? "Save Changes" : "Save Hardware Record")}
          </button>
        </div>
      </form>
      </div>

      <ClientFormModal
        open={newClientOpen}
        userEmail={userEmail}
        onClose={() => setNewClientOpen(false)}
        onSaved={(newClient) => {
          setClientOptions((current) =>
            [...current, { id: newClient.id, name: newClient.name, city: newClient.city }].sort(
              (a, b) => a.name.localeCompare(b.name)
            )
          );
          setClientId(newClient.id);
          setErrors((prev) => {
            const next = { ...prev };
            delete next.client_id;
            return next;
          });
          setNewClientOpen(false);
        }}
      />
    </>
  );
}
