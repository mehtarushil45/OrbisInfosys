"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Loader2,
  RotateCcw,
  ScanText,
  Sparkles,
  SwitchCamera,
  X,
} from "lucide-react";
import {
  extractSerialCandidatesFromOcr,
  type SerialCandidate,
} from "@/lib/ocr-parser";
import { runPaddleOcr, type PaddleModelTier } from "@/lib/paddle-ocr-client";
import { getReadableError } from "@/lib/utils";
import { validateUploadFile } from "@/lib/validators";

interface SerialScannerModalProps {
  open: boolean;
  onClose: () => void;
  onSaveSerials: (serials: string[]) => void;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function SerialScannerModal({
  open,
  onClose,
  onSaveSerials,
}: SerialScannerModalProps) {
  if (!open) return null;
  return (
    <SerialScannerModalInner onClose={onClose} onSaveSerials={onSaveSerials} />
  );
}

function SerialScannerModalInner({
  onClose,
  onSaveSerials,
}: Omit<SerialScannerModalProps, "open">) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  const onSaveRef = useRef(onSaveSerials);
  const previewUrlRef = useRef<string | null>(null);
  const hardwareZoomRef = useRef(false);
  const zoomRef = useRef<number>(1);

  useEffect(() => {
    onCloseRef.current = onClose;
    onSaveRef.current = onSaveSerials;
  }, [onClose, onSaveSerials]);

  const [step, setStep] = useState<"capture" | "scanning" | "review">("capture");
  const [cameraState, setCameraState] = useState<"starting" | "ready" | "error">(
    "starting"
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState(0);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [hasHardwareZoom, setHasHardwareZoom] = useState(false);

  const [statusMessage, setStatusMessage] = useState("Reading serial number...");
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [modelTier, setModelTier] = useState<PaddleModelTier>("tiny");
  const [candidates, setCandidates] = useState<SerialCandidate[]>([]);
  const [selectedSet, setSelectedSet] = useState<Set<string>>(new Set());
  const [manualText, setManualText] = useState("");
  const [rawText, setRawText] = useState("");
  const [showRaw, setShowRaw] = useState(false);

  const stopCamera = useCallback(() => {
    if (trackRef.current) {
      trackRef.current.stop();
      trackRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    hardwareZoomRef.current = false;
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const applyFocusAndZoom = useCallback(
    async (track: MediaStreamTrack, targetZoom: number) => {
      if (typeof track.getCapabilities !== "function") return;
      try {
        const caps = track.getCapabilities() as {
          torch?: boolean;
          focusMode?: string[];
          zoom?: { min: number; max: number };
        };
        setTorchSupported(Boolean(caps.torch));

        const advanced: Record<string, unknown>[] = [];
        if (caps.focusMode?.includes("continuous")) {
          advanced.push({ focusMode: "continuous" });
        }
        if (caps.zoom && caps.zoom.max > 1) {
          hardwareZoomRef.current = true;
          setHasHardwareZoom(true);
          const clamped = Math.min(caps.zoom.max, Math.max(caps.zoom.min, targetZoom));
          advanced.push({ zoom: clamped });
        } else {
          hardwareZoomRef.current = false;
          setHasHardwareZoom(false);
        }
        if (advanced.length > 0) {
          await track.applyConstraints({
            advanced: advanced as MediaTrackConstraintSet[],
          });
        }
      } catch {
        hardwareZoomRef.current = false;
        setHasHardwareZoom(false);
      }
    },
    []
  );

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      stopCamera();
      document.body.style.overflow = prevOverflow;
    };
  }, [stopCamera]);

  useEffect(() => {
    if (step !== "capture") {
      stopCamera();
      return;
    }

    let cancelled = false;
    const activeDeviceId = cameraDevices[cameraIndex]?.deviceId;

    async function startCamera() {
      stopCamera();
      setCameraState("starting");
      setCameraError(null);
      setTorchOn(false);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraState("error");
        setCameraError("Use Take Photo or Pick Photo below.");
        return;
      }

      try {
        const videoConstraints: MediaTrackConstraints = activeDeviceId
          ? {
              deviceId: { exact: activeDeviceId },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            }
          : {
              facingMode: { ideal: "environment" },
              width: { ideal: 1920 },
              height: { ideal: 1080 },
            };

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: videoConstraints,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const track = stream.getVideoTracks()[0] ?? null;
        trackRef.current = track;

        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        if (
          cameraDevices.length === 0 &&
          typeof navigator.mediaDevices.enumerateDevices === "function"
        ) {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const inputs = devices.filter((d) => d.kind === "videoinput");
            const rear = inputs.filter(
              (d) => !/(front|user|selfie|facetime)/i.test(d.label)
            );
            const list = rear.length > 0 ? rear : inputs;
            if (!cancelled && list.length > 1) {
              setCameraDevices(list);
              const currentId = track?.getSettings?.().deviceId;
              const matchIdx = list.findIndex((d) => d.deviceId === currentId);
              if (matchIdx >= 0) setCameraIndex(matchIdx);
            }
          } catch {
            // Ignore device listing errors
          }
        }

        await new Promise<void>((resolve) => {
          if (video.readyState >= 2) {
            resolve();
            return;
          }
          const onReady = () => {
            video.removeEventListener("loadeddata", onReady);
            resolve();
          };
          video.addEventListener("loadeddata", onReady);
          window.setTimeout(resolve, 600);
        });

        if (cancelled) return;
        if (track) await applyFocusAndZoom(track, zoomRef.current);
        setCameraState("ready");
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "";
        setCameraState("error");
        setCameraError(
          /Permission|NotAllowed|denied/i.test(msg)
            ? "Camera permission blocked. Use Take Photo or Pick Photo below."
            : "Camera unavailable. Use Take Photo or Pick Photo below."
        );
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, cameraIndex, applyFocusAndZoom, stopCamera]);

  function setPreviewFromFile(file: File) {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(file);
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }

  async function scanFile(file: File, tier: PaddleModelTier) {
    if (!file.type.startsWith("image/")) {
      setScanError("Choose a clear photo (JPG, PNG, or WebP).");
      setStep("review");
      return;
    }

    const sizeErr = validateUploadFile(file);
    if (sizeErr) {
      setScanError(sizeErr);
      setStep("review");
      return;
    }

    stopCamera();
    setHasHardwareZoom(false);
    setStep("scanning");
    setScanError(null);
    setLastFile(file);
    setModelTier(tier);
    setPreviewFromFile(file);
    setStatusMessage("Reading serial number...");

    try {
      const output = await runPaddleOcr(file, tier, (msg) =>
        setStatusMessage(
          msg
            .replace(/PP-OCRv6.*?\)/i, "text reader")
            .replace(/PaddleOCR/gi, "text")
        )
      );

      const found = extractSerialCandidatesFromOcr(output.text);
      const labeled = found.filter((c) => c.labeled);
      const autoSelected =
        labeled.length > 0
          ? labeled.map((c) => c.value)
          : found.length > 0
          ? [found[0].value]
          : [];

      setRawText(output.text);
      setCandidates(found);
      setSelectedSet(new Set(autoSelected));
      setManualText(autoSelected.join("\n"));
      setShowRaw(found.length === 0 && Boolean(output.text.trim()));
      setStep("review");
    } catch (err) {
      setScanError(`Could not read photo: ${getReadableError(err)}`);
      setStep("review");
    }
  }

  async function handleCaptureStrip() {
    const video = videoRef.current;
    if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) {
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const cssZoom = hardwareZoomRef.current ? 1 : zoomRef.current;

    // Crop strictly to the visible horizontal serial-number frame for maximum OCR accuracy
    const cropW = Math.min(vw, (vw * 0.9) / cssZoom);
    const cropH = Math.min(vh, (vh * 0.28) / cssZoom);
    const sx = Math.max(0, (vw - cropW) / 2);
    const sy = Math.max(0, (vh - cropH) / 2);

    const canvas = document.createElement("canvas");
    const targetW = Math.min(1800, Math.round(cropW));
    const scale = targetW / cropW;
    canvas.width = targetW;
    canvas.height = Math.max(1, Math.round(cropH * scale));

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92)
    );
    if (!blob) return;
    const file = new File([blob], `serial-${Date.now()}.jpg`, {
      type: "image/jpeg",
    });
    await scanFile(file, "tiny");
  }

  function toggleCandidate(value: string) {
    const next = new Set(selectedSet);
    if (next.has(value)) {
      next.delete(value);
    } else {
      next.add(value);
    }
    setSelectedSet(next);

    const currentLines = manualText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const key = value.toUpperCase();
    const updated = next.has(value)
      ? currentLines.some((l) => l.toUpperCase() === key)
        ? currentLines
        : [...currentLines, value]
      : currentLines.filter((l) => l.toUpperCase() !== key);

    setManualText(updated.join("\n"));
  }

  function handleSave() {
    const serials = manualText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (serials.length === 0) return;
    stopCamera();
    onSaveRef.current(serials);
  }

  async function handleZoomSelect(level: number) {
    setZoomLevel(level);
    zoomRef.current = level;
    if (trackRef.current) {
      await applyFocusAndZoom(trackRef.current, level);
    }
  }

  async function toggleTorch() {
    const track = trackRef.current;
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  function handleClose() {
    stopCamera();
    setHasHardwareZoom(false);
    onCloseRef.current();
  }

  const videoCssScale = !hasHardwareZoom && zoomLevel > 1 ? zoomLevel : 1;
  const finalSerialCount = manualText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean).length;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950"
      role="dialog"
      aria-modal="true"
      aria-label="Scan serial number"
    >
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void scanFile(file, "tiny");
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
          if (file) void scanFile(file, "tiny");
          e.target.value = "";
        }}
        className="hidden"
      />

      {/* Top Bar */}
      <div className="flex shrink-0 items-center justify-between border-b border-white/15 px-2 pt-[env(safe-area-inset-top)] text-white">
        <div className="flex h-14 min-w-0 items-center gap-1.5">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl active:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-semibold">Scan Serial Number</span>
        </div>

        {step === "capture" && (
          <div className="flex shrink-0 items-center gap-0.5 pr-1">
            {cameraDevices.length > 1 && (
              <button
                type="button"
                onClick={() => setCameraIndex((curr) => (curr + 1) % cameraDevices.length)}
                aria-label="Switch camera"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl active:bg-white/15"
              >
                <SwitchCamera className="h-5 w-5" />
              </button>
            )}
            {torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label={torchOn ? "Flashlight off" : "Flashlight on"}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl active:bg-white/15"
              >
                {torchOn ? (
                  <FlashlightOff className="h-5 w-5 text-amber-300" />
                ) : (
                  <Flashlight className="h-5 w-5" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Body */}
      {step === "capture" && (
        <>
          <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              style={{
                transform: videoCssScale > 1 ? `scale(${videoCssScale})` : undefined,
              }}
              className="h-full w-full object-cover transition-transform duration-150"
            />

            {cameraState === "starting" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-white">
                <Loader2 className="h-6 w-6 animate-spin" />
                <p className="text-sm font-medium">Opening camera...</p>
              </div>
            )}

            {cameraState === "error" && (
              <div className="absolute inset-0 flex items-center justify-center bg-white p-6 text-center">
                <div className="max-w-xs space-y-3">
                  <ScanText className="mx-auto h-8 w-8 text-neutral-700" />
                  <p className="text-sm font-medium text-neutral-900">{cameraError}</p>
                </div>
              </div>
            )}

            {cameraState === "ready" && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
                <div className="h-24 w-full max-w-md rounded-xl border-2 border-white shadow-[0_0_0_9999px_rgba(0,0,0,0.48)]" />
                <p className="mt-4 rounded-full bg-black/75 px-3.5 py-1.5 text-center text-xs font-medium text-white">
                  Fit printed serial number inside the box
                </p>

                <div className="pointer-events-auto mt-3 inline-flex items-center gap-1 rounded-full bg-black/65 p-1">
                  {ZOOM_LEVELS.map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => void handleZoomSelect(level)}
                      className={`min-w-[44px] rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        zoomLevel === level
                          ? "bg-white text-neutral-950"
                          : "text-white/85"
                      }`}
                    >
                      {level}×
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="shrink-0 space-y-2.5 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            {cameraState === "ready" && (
              <button
                type="button"
                onClick={() => void handleCaptureStrip()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 text-sm font-semibold text-white active:bg-neutral-800"
              >
                <ScanText className="h-4 w-4" />
                Read Serial Number
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-900 active:bg-neutral-100"
              >
                <Camera className="h-4 w-4" />
                Take Photo
              </button>
              <button
                type="button"
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-900 active:bg-neutral-100"
              >
                <ImagePlus className="h-4 w-4" />
                Pick Photo
              </button>
            </div>
          </div>
        </>
      )}

      {step === "scanning" && (
        <div className="flex flex-1 flex-col items-center justify-center bg-white p-6 text-center">
          {previewUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={previewUrl}
              alt="Scanned label"
              className="mb-5 max-h-40 w-auto max-w-full rounded-xl border border-neutral-200 object-contain"
            />
          )}
          <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
          <p className="mt-3 text-sm font-semibold text-neutral-950">
            {statusMessage}
          </p>
        </div>
      )}

      {step === "review" && (
        <div className="flex flex-1 flex-col overflow-hidden bg-white">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {previewUrl && (
              <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Scanned serial preview"
                  className="mx-auto max-h-36 w-auto max-w-full rounded object-contain"
                />
              </div>
            )}

            {scanError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
                {scanError}
              </div>
            )}

            {candidates.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Detected Serial Numbers (tap to toggle)
                </p>
                <div className="flex flex-wrap gap-2">
                  {candidates.map((cand) => {
                    const active = selectedSet.has(cand.value);
                    return (
                      <button
                        key={cand.value}
                        type="button"
                        onClick={() => toggleCandidate(cand.value)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 font-mono text-xs font-semibold transition ${
                          active
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-300 bg-white text-neutral-900"
                        }`}
                      >
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                        <span className="break-all">{cand.value}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="scanned-serial-edit"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-neutral-500"
              >
                Serial Number(s) to Save
              </label>
              <textarea
                id="scanned-serial-edit"
                rows={3}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="Type or edit serial number (one per line)"
                className="w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 font-mono text-base text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950 sm:text-sm"
              />
            </div>

            {modelTier === "tiny" && lastFile && (
              <button
                type="button"
                onClick={() => void scanFile(lastFile, "small")}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-neutral-200 bg-neutral-50 text-xs font-medium text-neutral-900 active:bg-neutral-100"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Retry with higher accuracy
              </button>
            )}

            {rawText && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setShowRaw((curr) => !curr)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-semibold text-neutral-700"
                >
                  <span>Raw Text</span>
                  {showRaw ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showRaw && (
                  <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words border-t border-neutral-200 p-3 font-mono text-[11px] text-neutral-800">
                    {rawText}
                  </pre>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => {
                setStep("capture");
                setScanError(null);
              }}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 active:bg-neutral-100"
            >
              <RotateCcw className="h-4 w-4" />
              Rescan
            </button>
            <button
              type="button"
              disabled={finalSerialCount === 0}
              onClick={handleSave}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white active:bg-neutral-800 disabled:opacity-50"
            >
              <Check className="h-4 w-4" />
              Use {finalSerialCount > 0 ? `${finalSerialCount} Serial${finalSerialCount === 1 ? "" : "s"}` : "Serial"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
