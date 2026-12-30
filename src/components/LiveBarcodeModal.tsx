"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Flashlight,
  FlashlightOff,
  Loader2,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { DecodedBarcode } from "@/lib/ocr-parser";

interface LiveBarcodeModalProps {
  open: boolean;
  onClose: () => void;
  onDone: (barcodes: DecodedBarcode[]) => void;
}

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = 1100;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
    window.setTimeout(() => void ctx.close(), 200);
  } catch {
    // Ignore audio errors on muted/restricted devices
  }
}

export function LiveBarcodeModal({
  open,
  onClose,
  onDone,
}: LiveBarcodeModalProps) {
  if (!open) return null;
  return <LiveBarcodeModalInner onClose={onClose} onDone={onDone} />;
}

function LiveBarcodeModalInner({
  onClose,
  onDone,
}: Omit<LiveBarcodeModalProps, "open">) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const soundEnabledRef = useRef(true);

  const [scanned, setScanned] = useState<DecodedBarcode[]>([]);
  const [status, setStatus] = useState<"starting" | "ready" | "error">("starting");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [lastFlash, setLastFlash] = useState<string | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  const stopCamera = useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    if (trackRef.current) {
      trackRef.current.stop();
      trackRef.current = null;
    }
    const video = videoRef.current;
    if (video && video.srcObject) {
      const stream = video.srcObject as MediaStream;
      for (const track of stream.getTracks()) {
        track.stop();
      }
      video.srcObject = null;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    async function startScanner() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus("error");
        setErrorMessage(
          "Live camera scanning is not supported on this browser. Please use Camera Scan / Choose Photo instead."
        );
        return;
      }

      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled || !videoRef.current) return;

        const reader = new BrowserMultiFormatReader();
        const constraints: MediaStreamConstraints = {
          audio: false,
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
        };

        const controls = await reader.decodeFromConstraints(
          constraints,
          videoRef.current,
          (result) => {
            if (!result || cancelled) return;
            const raw = result.getText()?.trim();
            if (!raw) return;
            const key = raw.toUpperCase();
            if (seenRef.current.has(key)) return;

            seenRef.current.add(key);
            const item: DecodedBarcode = {
              value: raw,
              format: String(result.getBarcodeFormat()),
              source: "zxing",
            };
            setScanned((current) => [item, ...current]);
            setLastFlash(raw);
            window.setTimeout(() => setLastFlash(null), 900);

            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate(70);
            }
            if (soundEnabledRef.current) {
              playScanBeep();
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }

        stopRef.current = () => controls.stop();
        setStatus("ready");

        // Check flashlight support on mobile devices
        const stream = videoRef.current?.srcObject as MediaStream | null;
        const track = stream?.getVideoTracks()[0] ?? null;
        trackRef.current = track;
        if (track && typeof track.getCapabilities === "function") {
          const caps = track.getCapabilities() as { torch?: boolean };
          if (caps.torch) {
            setTorchSupported(true);
          }
        }
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "";
        setStatus("error");
        if (/Permission|NotAllowed|denied/i.test(message)) {
          setErrorMessage(
            "Camera access was blocked. Allow camera permission in your browser settings, or use Photo Scan instead."
          );
        } else {
          setErrorMessage(
            "Could not start the rear camera. Please try Camera Scan / Choose Photo instead."
          );
        }
      }
    }

    void startScanner();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      cancelled = true;
      window.removeEventListener("keydown", handleKey);
      stopCamera();
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose, stopCamera]);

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

  function removeItem(value: string) {
    seenRef.current.delete(value.toUpperCase());
    setScanned((current) => current.filter((item) => item.value !== value));
  }

  function handleClose() {
    stopCamera();
    onClose();
  }

  function handleConfirm() {
    stopCamera();
    onDone([...scanned].reverse());
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950"
      role="dialog"
      aria-modal="true"
      aria-label="Live barcode and QR scanner"
    >
      {/* Top Bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/15 px-3 text-white">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close scanner"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
          <span className="truncate text-sm font-semibold">
            Live Barcode / QR Scanner
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSoundEnabled((curr) => !curr)}
            aria-label={soundEnabled ? "Mute beep" : "Unmute beep"}
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
          >
            {soundEnabled ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5 text-white/60" />
            )}
          </button>
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              aria-label={torchOn ? "Turn off flashlight" : "Turn on flashlight"}
              className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-white/10"
            >
              {torchOn ? (
                <FlashlightOff className="h-5 w-5 text-amber-300" />
              ) : (
                <Flashlight className="h-5 w-5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Camera View */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden bg-black">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="h-full w-full object-cover"
        />

        {status === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-white">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm font-medium">Opening rear camera...</p>
          </div>
        )}

        {status === "error" && (
          <div className="absolute inset-0 flex items-center justify-center bg-white p-6 text-center">
            <div className="max-w-sm">
              <p className="text-base font-semibold text-neutral-950">
                Camera Unavailable
              </p>
              <p className="mt-2 text-sm text-neutral-600">{errorMessage}</p>
              <button
                type="button"
                onClick={handleClose}
                className="mt-5 inline-flex h-11 items-center justify-center rounded-lg bg-neutral-950 px-5 text-sm font-semibold text-white"
              >
                Use Photo Scan Instead
              </button>
            </div>
          </div>
        )}

        {status === "ready" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
            <div className="relative h-48 w-full max-w-xs rounded-2xl border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]">
              <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-[#DC2626]/90" />
            </div>
            <p className="mt-4 rounded-full bg-black/65 px-3.5 py-1.5 text-xs font-medium text-white">
              {lastFlash
                ? `Scanned: ${lastFlash}`
                : "Hold steady over barcode or QR sticker (scan multiple!)"}
            </p>
          </div>
        )}
      </div>

      {/* Bottom White Sheet */}
      <div className="shrink-0 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {scanned.length === 0 ? (
          <div className="flex items-center justify-between gap-3 py-1">
            <p className="text-sm text-neutral-600">
              No barcodes scanned yet. You can scan 1 or multiple boxes in a row.
            </p>
            <button
              type="button"
              onClick={handleClose}
              className="inline-flex h-10 shrink-0 items-center rounded-lg border border-neutral-300 px-3.5 text-sm font-medium text-neutral-900"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="max-h-32 space-y-1.5 overflow-y-auto">
              {scanned.map((item) => (
                <div
                  key={item.value}
                  className="flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Check className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span className="truncate font-mono text-xs font-semibold text-neutral-950">
                      {item.value}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.value)}
                    aria-label={`Remove ${item.value}`}
                    className="rounded p-1 text-neutral-400 hover:bg-red-50 hover:text-[#DC2626]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800"
            >
              <Check className="h-4 w-4" />
              Use {scanned.length} Scanned {scanned.length === 1 ? "Serial" : "Serials"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
