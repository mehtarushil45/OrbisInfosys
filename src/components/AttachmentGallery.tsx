"use client";

import { useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  ImageOff,
  Trash2,
  X,
} from "lucide-react";
import { formatFileSize, isImageMime } from "@/lib/format";
import type { HardwareAttachment } from "@/lib/types";
import { ConfirmDialog } from "./ConfirmDialog";

interface AttachmentGalleryProps {
  attachments: HardwareAttachment[];
  onDelete?: (attachment: HardwareAttachment) => Promise<void>;
}

export function AttachmentGallery({ attachments, onDelete }: AttachmentGalleryProps) {
  const images = attachments.filter((a) => isImageMime(a.file_type));
  const documents = attachments.filter((a) => !isImageMime(a.file_type));

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [pendingDelete, setPendingDelete] = useState<HardwareAttachment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const activeImage = lightboxIndex !== null ? images[lightboxIndex] ?? null : null;

  useEffect(() => {
    if (lightboxIndex === null) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setLightboxIndex(null);
      if (event.key === "ArrowRight" && images.length > 1) {
        setLightboxIndex((curr) => (curr === null ? null : (curr + 1) % images.length));
      }
      if (event.key === "ArrowLeft" && images.length > 1) {
        setLightboxIndex((curr) =>
          curr === null ? null : (curr - 1 + images.length) % images.length
        );
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKey);
    };
  }, [lightboxIndex, images.length]);

  async function confirmDelete() {
    if (!pendingDelete || !onDelete) return;
    setDeleting(true);
    try {
      await onDelete(pendingDelete);
      setPendingDelete(null);
      setLightboxIndex(null);
    } finally {
      setDeleting(false);
    }
  }

  if (attachments.length === 0) {
    return (
      <p className="text-sm text-neutral-500">
        No photos or documents uploaded yet.
      </p>
    );
  }

  return (
    <div className="space-y-5">
      {images.length > 0 && (
        <div>
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Photos ({images.length})
          </h4>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {images.map((image, index) => (
              <div
                key={image.id}
                className="group relative overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50"
              >
                {image.signed_url ? (
                  <button
                    type="button"
                    onClick={() => setLightboxIndex(index)}
                    className="block aspect-[4/3] w-full overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-950"
                    title={`Open ${image.file_name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={image.signed_url}
                      alt={image.file_name}
                      className="h-full w-full object-cover transition duration-200 group-hover:scale-[1.03]"
                    />
                  </button>
                ) : (
                  <div className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 p-3 text-center text-neutral-400">
                    <ImageOff className="h-5 w-5" />
                    <span className="text-[11px]">Preview unavailable</span>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-white px-2.5 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-neutral-900" title={image.file_name}>
                      {image.file_name}
                    </p>
                    <p className="text-[11px] text-neutral-500">{formatFileSize(image.file_size)}</p>
                  </div>
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(image)}
                      aria-label={`Delete ${image.file_name}`}
                      className="rounded-md p-1.5 text-neutral-400 transition hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {documents.length > 0 && (
        <div>
          <h4 className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-neutral-500">
            Documents / Invoices ({documents.length})
          </h4>
          <div className="space-y-2">
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-white px-3.5 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-800">
                    <FileText className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-neutral-950" title={doc.file_name}>
                      {doc.file_name}
                    </p>
                    <p className="text-xs text-neutral-500">
                      PDF · {formatFileSize(doc.file_size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {doc.signed_url && (
                    <a
                      href={doc.signed_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open
                    </a>
                  )}
                  {onDelete && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(doc)}
                      aria-label={`Delete ${doc.file_name}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-500 transition hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lightbox */}
      {activeImage && activeImage.signed_url && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Photo viewer"
          onClick={() => setLightboxIndex(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-neutral-200 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-neutral-950">
                  {activeImage.file_name}
                </p>
                <p className="text-xs text-neutral-500">
                  {(lightboxIndex ?? 0) + 1} of {images.length} · {formatFileSize(activeImage.file_size)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={activeImage.signed_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 text-xs font-medium text-neutral-900 transition hover:bg-neutral-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Open Original
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxIndex(null)}
                  aria-label="Close photo viewer"
                  className="rounded-lg p-1.5 text-neutral-600 transition hover:bg-neutral-100 hover:text-neutral-950"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="relative flex min-h-[240px] flex-1 items-center justify-center bg-neutral-100 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={activeImage.signed_url}
                alt={activeImage.file_name}
                className="max-h-[72vh] w-auto max-w-full rounded-lg object-contain"
              />
              {images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous photo"
                    onClick={() =>
                      setLightboxIndex((curr) =>
                        curr === null ? null : (curr - 1 + images.length) % images.length
                      )
                    }
                    className="absolute left-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white/95 text-neutral-900 shadow transition hover:bg-white"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next photo"
                    onClick={() =>
                      setLightboxIndex((curr) =>
                        curr === null ? null : (curr + 1) % images.length
                      )
                    }
                    className="absolute right-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-white/95 text-neutral-900 shadow transition hover:bg-white"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete Attachment?"
        description={`Remove "${pendingDelete?.file_name ?? ""}" permanently? This cannot be undone.`}
        confirmLabel="Delete File"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  );
}
