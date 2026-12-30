"use client";

import { useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ImagePlus,
  Loader2,
  QrCode,
  RotateCcw,
  ScanText,
  Sparkles,
  X,
} from "lucide-react";
import { decodeBarcodesFromFile } from "@/lib/barcode-client";
import {
  parseHardwareScanResult,
  type DecodedBarcode,
  type OcrExtractedFields,
} from "@/lib/ocr-parser";
import {
  getPaddleModelLabel,
  runPaddleOcr,
  type PaddleModelTier,
} from "@/lib/paddle-ocr-client";
import type { Category } from "@/lib/types";
import { getReadableError } from "@/lib/utils";
import { validateUploadFile } from "@/lib/validators";
import { LiveBarcodeModal } from "./LiveBarcodeModal";
import { useToast } from "./Toast";

export interface AppliedScanValues {
  title?: string;
  brand?: string;
  model?: string;
  serialNumbers?: string;
  quantity?: string;
  installedDate?: string;
  warrantyExpiry?: string;
  invoiceNumber?: string;
  amountInr?: string;
  categoryId?: string;
  attachFile?: File;
}

interface OcrScannerCardProps {
  categories: Category[];
  onApply: (values: AppliedScanValues) => void;
  onApplyBarcodesOnly: (barcodes: DecodedBarcode[]) => void;
}

type FieldKey =
  | "title"
  | "categoryId"
  | "brand"
  | "model"
  | "serialNumbers"
  | "quantity"
  | "installedDate"
  | "warrantyExpiry"
  | "invoiceNumber"
  | "amountInr";

interface DraftFields {
  title: string;
  categoryId: string;
  brand: string;
  model: string;
  serialNumbers: string;
  quantity: string;
  installedDate: string;
  warrantyExpiry: string;
  invoiceNumber: string;
  amountInr: string;
}

export function OcrScannerCard({
  categories,
  onApply,
  onApplyBarcodesOnly,
}: OcrScannerCardProps) {
  const { showToast } = useToast();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [modelTierUsed, setModelTierUsed] = useState<PaddleModelTier>("tiny");
  const [averageScore, setAverageScore] = useState<number>(0);
  const [extracted, setExtracted] = useState<OcrExtractedFields | null>(null);
  const [draft, setDraft] = useState<DraftFields | null>(null);
  const [selected, setSelected] = useState<Record<FieldKey, boolean>>({
    title: false,
    categoryId: false,
    brand: false,
    model: false,
    serialNumbers: false,
    quantity: false,
    installedDate: false,
    warrantyExpiry: false,
    invoiceNumber: false,
    amountInr: false,
  });
  const [attachScannedPhoto, setAttachScannedPhoto] = useState(true);
  const [showRawText, setShowRawText] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);

  async function processImageFile(file: File, tier: PaddleModelTier) {
    if (!file.type.startsWith("image/")) {
      showToast(
        "Choose a clear photo (JPG, PNG, or WebP) to scan. PDFs can be attached below.",
        "error"
      );
      return;
    }

    const sizeError = validateUploadFile(file);
    if (sizeError) {
      showToast(sizeError, "error");
      return;
    }

    setScanError(null);
    setScanning(true);
    setLastFile(file);
    setModelTierUsed(tier);
    setStatusMessage("Scanning barcodes & QR codes...");

    try {
      // Layer 1: Exact barcode/QR decoding (instant, 100% checksum accuracy)
      const barcodes = await decodeBarcodesFromFile(file);

      // Layer 2: PaddleOCR PP-OCRv6 running locally in the browser
      const ocrOutput = await runPaddleOcr(file, tier, (msg) =>
        setStatusMessage(msg)
      );

      const parsed = parseHardwareScanResult(
        ocrOutput.text,
        categories,
        barcodes
      );

      setAverageScore(ocrOutput.averageScore);
      setExtracted(parsed);
      setDraft({
        title: parsed.title ?? "",
        categoryId: parsed.suggestedCategoryId ?? "",
        brand: parsed.brand ?? "",
        model: parsed.model ?? "",
        serialNumbers: parsed.serialNumbers ?? "",
        quantity: parsed.quantity ? String(parsed.quantity) : "",
        installedDate: parsed.installedDate ?? "",
        warrantyExpiry: parsed.warrantyExpiry ?? "",
        invoiceNumber: parsed.invoiceNumber ?? "",
        amountInr: parsed.amountInr ?? "",
      });
      setSelected({
        title: Boolean(parsed.title),
        categoryId: Boolean(parsed.suggestedCategoryId),
        brand: Boolean(parsed.brand),
        model: Boolean(parsed.model),
        serialNumbers: Boolean(parsed.serialNumbers),
        quantity: Boolean(parsed.quantity),
        installedDate: Boolean(parsed.installedDate),
        warrantyExpiry: Boolean(parsed.warrantyExpiry),
        invoiceNumber: Boolean(parsed.invoiceNumber),
        amountInr: Boolean(parsed.amountInr),
      });
      setAttachScannedPhoto(true);
      setShowRawText(parsed.detectedFieldCount === 0 && Boolean(parsed.rawText));
    } catch (err) {
      setScanError(
        `Could not scan this photo: ${getReadableError(err)}. Check your internet connection for first-time PaddleOCR model loading and try again.`
      );
    } finally {
      setScanning(false);
      setStatusMessage("");
    }
  }

  function handleReset() {
    setExtracted(null);
    setDraft(null);
    setLastFile(null);
    setScanError(null);
    setShowRawText(false);
  }

  function handleApply() {
    if (!draft) return;
    const values: AppliedScanValues = {};
    if (selected.title && draft.title.trim()) values.title = draft.title.trim();
    if (selected.categoryId && draft.categoryId) values.categoryId = draft.categoryId;
    if (selected.brand && draft.brand.trim()) values.brand = draft.brand.trim();
    if (selected.model && draft.model.trim()) values.model = draft.model.trim();
    if (selected.serialNumbers && draft.serialNumbers.trim()) {
      values.serialNumbers = draft.serialNumbers.trim();
    }
    if (selected.quantity && draft.quantity.trim()) {
      values.quantity = draft.quantity.trim();
    }
    if (selected.installedDate && draft.installedDate) {
      values.installedDate = draft.installedDate;
    }
    if (selected.warrantyExpiry && draft.warrantyExpiry) {
      values.warrantyExpiry = draft.warrantyExpiry;
    }
    if (selected.invoiceNumber && draft.invoiceNumber.trim()) {
      values.invoiceNumber = draft.invoiceNumber.trim();
    }
    if (selected.amountInr && draft.amountInr.trim()) {
      values.amountInr = draft.amountInr.trim();
    }
    if (attachScannedPhoto && lastFile) {
      values.attachFile = lastFile;
    }

    onApply(values);
    handleReset();
  }

  async function handleCopyRaw() {
    if (!extracted?.rawText) return;
    try {
      await navigator.clipboard.writeText(extracted.rawText);
      setCopiedRaw(true);
      window.setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      showToast("Could not copy scanned text.", "error");
    }
  }

  const selectedCount = Object.values(selected).filter(Boolean).length;

  return (
    <>
      <section className="rounded-xl border border-neutral-300 bg-white p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-neutral-950 text-white">
              <ScanText className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-neutral-950">
                Smart Scan (Barcode + PaddleOCR)
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">
                Scan a CCTV box sticker, serial label, or bill to auto-fill details. Runs 100% privately on your phone — zero cost.
              </p>
            </div>
          </div>
          {extracted && !scanning && (
            <button
              type="button"
              onClick={handleReset}
              aria-label="Clear scan result"
              className="rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-950"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Hidden file inputs */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processImageFile(file, "tiny");
            e.target.value = "";
          }}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void processImageFile(file, "tiny");
            e.target.value = "";
          }}
          className="hidden"
        />

        {/* Idle / Action Buttons (Mobile-First Big Tap Targets) */}
        {!scanning && !extracted && (
          <div className="mt-4 space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-3 text-sm font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.99]"
              >
                <Camera className="h-4 w-4 shrink-0" />
                <span>Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="flex h-12 items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-50 active:scale-[0.99]"
              >
                <ImagePlus className="h-4 w-4 shrink-0" />
                <span>Pick Photo</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLiveModalOpen(true)}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm font-medium text-neutral-900 transition hover:bg-neutral-100 active:scale-[0.99]"
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span>Live Barcode / QR Scanner (Exact Serials)</span>
            </button>
          </div>
        )}

        {/* Loading State */}
        {scanning && (
          <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
            <div className="flex items-center gap-2.5 text-sm font-medium text-neutral-950">
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              <span>{statusMessage || "Scanning photo..."}</span>
            </div>
            <p className="mt-1.5 text-xs text-neutral-500">
              Keep this tab open. First scan caches PaddleOCR (~6 MB) in your phone browser so future scans are much faster.
            </p>
          </div>
        )}

        {/* Error State */}
        {scanError && !scanning && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-xs leading-relaxed text-red-800">
            {scanError}
          </div>
        )}

        {/* Review & Apply State */}
        {extracted && draft && !scanning && (
          <div className="mt-4 space-y-4 border-t border-neutral-200 pt-4">
            {/* Status Chips */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {extracted.barcodes.length > 0 && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-medium text-emerald-800">
                  <Check className="h-3.5 w-3.5" />
                  {extracted.barcodes.length}{" "}
                  {extracted.barcodes.length === 1 ? "exact barcode" : "exact barcodes"}
                </span>
              )}
              <span className="inline-flex items-center gap-1 rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 font-medium text-neutral-700">
                {getPaddleModelLabel(modelTierUsed).split(" (")[0]}
                {averageScore > 0 ? ` · ${Math.round(averageScore * 100)}% conf.` : ""}
              </span>
            </div>

            {extracted.detectedFieldCount === 0 ? (
              <p className="text-sm text-neutral-600">
                No structured fields were matched automatically. Check the raw scanned text below or retry with the high-accuracy model.
              </p>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-neutral-600">
                  Review and verify before applying (check 0 vs O and 1 vs I on serials):
                </p>

                <ScanFieldRow
                  checked={selected.title}
                  onToggle={(val) => setSelected((s) => ({ ...s, title: val }))}
                  label="Item Name"
                  value={draft.title}
                  onChange={(val) => {
                    setDraft((d) => (d ? { ...d, title: val } : d));
                    if (val.trim()) setSelected((s) => ({ ...s, title: true }));
                  }}
                />

                {categories.length > 0 && (
                  <label className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5">
                    <input
                      type="checkbox"
                      checked={selected.categoryId}
                      onChange={(e) =>
                        setSelected((s) => ({ ...s, categoryId: e.target.checked }))
                      }
                      className="mt-2.5 h-4 w-4 shrink-0 accent-neutral-950"
                    />
                    <div className="min-w-0 flex-1">
                      <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                        Category
                      </span>
                      <select
                        value={draft.categoryId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDraft((d) => (d ? { ...d, categoryId: val } : d));
                          setSelected((s) => ({ ...s, categoryId: Boolean(val) }));
                        }}
                        className="mt-1 h-10 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:h-9 sm:text-sm"
                      >
                        <option value="">Uncategorized</option>
                        {categories.map((cat) => (
                          <option key={cat.id} value={cat.id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </label>
                )}

                <ScanFieldRow
                  checked={selected.serialNumbers}
                  onToggle={(val) =>
                    setSelected((s) => ({ ...s, serialNumbers: val }))
                  }
                  label={
                    extracted.barcodes.length > 0
                      ? "Serial Number(s) — Barcode Exact"
                      : "Serial Number(s)"
                  }
                  value={draft.serialNumbers}
                  mono
                  multiline
                  onChange={(val) => {
                    setDraft((d) => (d ? { ...d, serialNumbers: val } : d));
                    if (val.trim()) setSelected((s) => ({ ...s, serialNumbers: true }));
                  }}
                />

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <ScanFieldRow
                    checked={selected.brand}
                    onToggle={(val) => setSelected((s) => ({ ...s, brand: val }))}
                    label="Brand"
                    value={draft.brand}
                    onChange={(val) => {
                      setDraft((d) => (d ? { ...d, brand: val } : d));
                      if (val.trim()) setSelected((s) => ({ ...s, brand: true }));
                    }}
                  />
                  <ScanFieldRow
                    checked={selected.model}
                    onToggle={(val) => setSelected((s) => ({ ...s, model: val }))}
                    label="Model"
                    value={draft.model}
                    onChange={(val) => {
                      setDraft((d) => (d ? { ...d, model: val } : d));
                      if (val.trim()) setSelected((s) => ({ ...s, model: true }));
                    }}
                  />
                  <ScanFieldRow
                    checked={selected.quantity}
                    onToggle={(val) => setSelected((s) => ({ ...s, quantity: val }))}
                    label="Quantity"
                    type="number"
                    value={draft.quantity}
                    onChange={(val) => {
                      setDraft((d) => (d ? { ...d, quantity: val } : d));
                      if (val.trim()) setSelected((s) => ({ ...s, quantity: true }));
                    }}
                  />
                  <ScanFieldRow
                    checked={selected.installedDate}
                    onToggle={(val) =>
                      setSelected((s) => ({ ...s, installedDate: val }))
                    }
                    label="Date"
                    type="date"
                    value={draft.installedDate}
                    onChange={(val) => {
                      setDraft((d) => (d ? { ...d, installedDate: val } : d));
                      setSelected((s) => ({ ...s, installedDate: Boolean(val) }));
                    }}
                  />
                  {(draft.warrantyExpiry || selected.warrantyExpiry) && (
                    <ScanFieldRow
                      checked={selected.warrantyExpiry}
                      onToggle={(val) =>
                        setSelected((s) => ({ ...s, warrantyExpiry: val }))
                      }
                      label="Warranty Expiry"
                      type="date"
                      value={draft.warrantyExpiry}
                      onChange={(val) => {
                        setDraft((d) => (d ? { ...d, warrantyExpiry: val } : d));
                        setSelected((s) => ({ ...s, warrantyExpiry: Boolean(val) }));
                      }}
                    />
                  )}
                  {(draft.invoiceNumber || selected.invoiceNumber) && (
                    <ScanFieldRow
                      checked={selected.invoiceNumber}
                      onToggle={(val) =>
                        setSelected((s) => ({ ...s, invoiceNumber: val }))
                      }
                      label="Invoice #"
                      value={draft.invoiceNumber}
                      onChange={(val) => {
                        setDraft((d) => (d ? { ...d, invoiceNumber: val } : d));
                        if (val.trim()) {
                          setSelected((s) => ({ ...s, invoiceNumber: true }));
                        }
                      }}
                    />
                  )}
                  {(draft.amountInr || selected.amountInr) && (
                    <ScanFieldRow
                      checked={selected.amountInr}
                      onToggle={(val) => setSelected((s) => ({ ...s, amountInr: val }))}
                      label="Amount (₹)"
                      value={draft.amountInr}
                      onChange={(val) => {
                        setDraft((d) => (d ? { ...d, amountInr: val } : d));
                        if (val.trim()) setSelected((s) => ({ ...s, amountInr: true }));
                      }}
                    />
                  )}
                </div>
              </div>
            )}

            {/* Attach Photo Option */}
            {lastFile && (
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-sm text-neutral-900">
                <input
                  type="checkbox"
                  checked={attachScannedPhoto}
                  onChange={(e) => setAttachScannedPhoto(e.target.checked)}
                  className="h-4 w-4 shrink-0 accent-neutral-950"
                />
                <span>Also attach this scanned photo to the record</span>
              </label>
            )}

            {/* High-accuracy retry (only when tiny was used) */}
            {modelTierUsed === "tiny" && lastFile && (
              <button
                type="button"
                onClick={() => void processImageFile(lastFile, "small")}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 px-3 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100"
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
                Not accurate enough? Retry with High-Accuracy Model (~31 MB)
              </button>
            )}

            {/* Raw Text Disclosure */}
            {extracted.rawText && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setShowRawText((curr) => !curr)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-semibold text-neutral-700"
                >
                  <span>Raw Scanned Text</span>
                  {showRawText ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showRawText && (
                  <div className="border-t border-neutral-200 p-3">
                    <div className="mb-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleCopyRaw}
                        className="inline-flex items-center gap-1 rounded border border-neutral-300 bg-white px-2 py-1 text-[11px] font-medium text-neutral-800"
                      >
                        {copiedRaw ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" /> Copy
                          </>
                        )}
                      </button>
                    </div>
                    <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] text-neutral-800">
                      {extracted.rawText}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Apply / Rescan Actions */}
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-neutral-50"
              >
                <RotateCcw className="h-4 w-4" />
                Scan Another
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={selectedCount === 0 && !attachScannedPhoto}
                className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50 sm:h-11"
              >
                <Check className="h-4 w-4" />
                Apply {selectedCount > 0 ? `${selectedCount} Field${selectedCount === 1 ? "" : "s"}` : "Photo"}
              </button>
            </div>
          </div>
        )}
      </section>

      <LiveBarcodeModal
        open={liveModalOpen}
        onClose={() => setLiveModalOpen(false)}
        onDone={(barcodes) => {
          setLiveModalOpen(false);
          if (barcodes.length > 0) {
            onApplyBarcodesOnly(barcodes);
          }
        }}
      />
    </>
  );
}

function ScanFieldRow({
  checked,
  onToggle,
  label,
  value,
  onChange,
  type = "text",
  mono = false,
  multiline = false,
}: {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  mono?: boolean;
  multiline?: boolean;
}) {
  return (
    <label className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-neutral-50/70 p-2.5">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="mt-2.5 h-4 w-4 shrink-0 accent-neutral-950"
      />
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
          {label}
        </span>
        {multiline ? (
          <textarea
            rows={2}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-2 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:text-sm ${
              mono ? "font-mono" : ""
            }`}
          />
        ) : (
          <input
            type={type}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className={`mt-1 h-10 w-full rounded-lg border border-neutral-300 bg-white px-2.5 text-base text-neutral-950 focus:border-neutral-950 focus:outline-none sm:h-9 sm:text-sm ${
              mono ? "font-mono" : ""
            }`}
          />
        )}
      </div>
    </label>
  );
}
