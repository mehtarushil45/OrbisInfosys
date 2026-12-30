"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Flashlight,
  FlashlightOff,
  Loader2,
  SwitchCamera,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  createHybridBarcodeScanner,
  decodeBarcodesFromFile,
  type HybridBarcodeScanner,
} from "@/lib/barcode-client";
import type { DecodedBarcode } from "@/lib/ocr-parser";

interface LiveBarcodeModalProps {
  open: boolean;
  onClose: () => void;
  onDone: (barcodes: DecodedBarcode[]) => void;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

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
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const seenRef = useRef<Set<string>>(new Set());
  const loopTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(true);
  const zoomRef = useRef<number>(1);
  const hardwareZoomRef = useRef(false);

  // Keep parent callbacks stable so camera NEVER restarts on parent re-renders
  const onCloseRef = useRef(onClose);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onCloseRef.current = onClose;
    onDoneRef.current = onDone;
  }, [onClose, onDone]);

  const [scanned, setScanned] = useState<DecodedBarcode[]>([]);
  const [status, setStatus] = useState<"starting" | "ready" | "error">("starting");
  const [engineLabel, setEngineLabel] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [zoomLevel, setZoomLevel] = useState<number>(1);
  const [hasHardwareZoom, setHasHardwareZoom] = useState(false);
  const [cameraDevices, setCameraDevices] = useState<MediaDeviceInfo[]>([]);
  const [cameraIndex, setCameraIndex] = useState<number>(0);
  const [lastFlash, setLastFlash] = useState<string | null>(null);
  const [snapping, setSnapping] = useState(false);
  const [snapFeedback, setSnapFeedback] = useState<string | null>(null);

  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);

  useEffect(() => {
    zoomRef.current = zoomLevel;
  }, [zoomLevel]);

  const stopCamera = useCallback(() => {
    if (loopTimerRef.current !== null) {
      window.clearTimeout(loopTimerRef.current);
      loopTimerRef.current = null;
    }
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
    const video = videoRef.current;
    if (video) {
      video.srcObject = null;
    }
    hardwareZoomRef.current = false;
    setHasHardwareZoom(false);
  }, []);

  const addBarcodeItems = useCallback((items: DecodedBarcode[]) => {
    let addedCount = 0;
    let latestValue: string | null = null;
    const newlyAdded: DecodedBarcode[] = [];

    for (const item of items) {
      const cleaned = item.value.trim();
      if (!cleaned) continue;
      const key = cleaned.toUpperCase();
      if (seenRef.current.has(key)) continue;
      seenRef.current.add(key);
      newlyAdded.push({ ...item, value: cleaned });
      latestValue = cleaned;
      addedCount += 1;
    }

    if (addedCount > 0) {
      setScanned((current) => [...newlyAdded.reverse(), ...current]);
      setLastFlash(latestValue);
      window.setTimeout(() => setLastFlash(null), 950);

      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate(70);
      }
      if (soundEnabledRef.current) {
        playScanBeep();
      }
    }
    return addedCount;
  }, []);

  const applyCameraFocusAndZoom = useCallback(async (track: MediaStreamTrack, targetZoom: number) => {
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
      // Some iOS Safari builds reject optional advanced constraints safely
      hardwareZoomRef.current = false;
      setHasHardwareZoom(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const activeDeviceId = cameraDevices[cameraIndex]?.deviceId;

    async function startScanner() {
      stopCamera();
      setStatus("starting");
      setErrorMessage(null);
      setTorchOn(false);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setStatus("error");
        setErrorMessage(
          "Live camera scanning is not supported on this browser. Tap 'Snap Close-Up Photo' below instead."
        );
        return;
      }

      let scanner: HybridBarcodeScanner;
      try {
        scanner = await createHybridBarcodeScanner();
        if (cancelled) return;
        setEngineLabel(
          scanner.engine === "native" ? "Native + ZXing WASM" : "ZXing-C++ WASM"
        );
      } catch {
        if (cancelled) return;
        setStatus("error");
        setErrorMessage(
          "Could not load the barcode engine. Check your internet connection or use 'Snap Close-Up Photo' below."
        );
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

        // Populate rear camera switcher only once (after permission is granted so labels exist)
        if (cameraDevices.length === 0 && typeof navigator.mediaDevices.enumerateDevices === "function") {
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoInputs = devices.filter((d) => d.kind === "videoinput");
            const rearCameras = videoInputs.filter(
              (d) => !/(front|user|selfie|facetime)/i.test(d.label)
            );
            const list = rearCameras.length > 0 ? rearCameras : videoInputs;
            if (!cancelled && list.length > 1) {
              setCameraDevices(list);
              const currentId = track?.getSettings?.().deviceId;
              const matchedIdx = list.findIndex((d) => d.deviceId === currentId);
              if (matchedIdx >= 0) setCameraIndex(matchedIdx);
            }
          } catch {
            // Ignore device enumeration errors
          }
        }

        // Wait until video frame data is ready before applying iOS/Android autofocus & zoom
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
        if (track) {
          await applyCameraFocusAndZoom(track, zoomRef.current);
        }

        setStatus("ready");

        if (!workCanvasRef.current) {
          workCanvasRef.current = document.createElement("canvas");
        }
        const canvas = workCanvasRef.current;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        let tick = 0;

        const scanTick = async () => {
          if (cancelled || !videoRef.current || !ctx) return;

          const v = videoRef.current;
          if (v.readyState >= 2 && v.videoWidth > 0 && v.videoHeight > 0) {
            tick += 1;
            const useWideFrame = tick % 3 === 0;
            const cssZoom = hardwareZoomRef.current ? 1 : zoomRef.current;

            const vw = v.videoWidth;
            const vh = v.videoHeight;

            // Crop tightly to viewfinder region on odd ticks for faster, sharper 1D barcode reading
            let sx = 0;
            let sy = 0;
            let sw = vw;
            let sh = vh;

            if (!useWideFrame) {
              const cropW = Math.min(vw, (vw * 0.88) / cssZoom);
              const cropH = Math.min(vh, (vh * 0.48) / cssZoom);
              sx = Math.max(0, (vw - cropW) / 2);
              sy = Math.max(0, (vh - cropH) / 2);
              sw = cropW;
              sh = cropH;
            } else if (cssZoom > 1) {
              const cropW = vw / cssZoom;
              const cropH = vh / cssZoom;
              sx = (vw - cropW) / 2;
              sy = (vh - cropH) / 2;
              sw = cropW;
              sh = cropH;
            }

            const targetMax = useWideFrame ? 1280 : 1120;
            const scale = Math.min(1, targetMax / Math.max(sw, sh));
            canvas.width = Math.max(1, Math.round(sw * scale));
            canvas.height = Math.max(1, Math.round(sh * scale));
            ctx.drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

            try {
              // Every 4th tick on Android native mode, also invoke ZXing-C++ WASM for dense 1D stickers
              const items =
                scanner.engine === "native" && tick % 4 === 0
                  ? await scanner.detectWithWasm(canvas)
                  : await scanner.detect(canvas);

              if (!cancelled && items.length > 0) {
                addBarcodeItems(items);
              }
            } catch {
              // Ignore per-frame decode errors
            }
          }

          if (!cancelled) {
            loopTimerRef.current = window.setTimeout(() => void scanTick(), 130);
          }
        };

        void scanTick();
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : "";
        setStatus("error");
        if (/Permission|NotAllowed|denied/i.test(message)) {
          setErrorMessage(
            "Camera access was blocked. Allow camera permission in browser settings, or tap 'Snap Close-Up Photo' below."
          );
        } else {
          setErrorMessage(
            "Could not start the rear camera. Tap 'Snap Close-Up Photo' below to use your phone's camera directly."
          );
        }
      }
    }

    void startScanner();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onCloseRef.current();
      }
    };
    window.addEventListener("keydown", handleKey);

    return () => {
      cancelled = true;
      window.removeEventListener("keydown", handleKey);
      stopCamera();
      document.body.style.overflow = prevOverflow;
    };
    // Intentionally re-run only when user switches rear camera lens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cameraIndex, applyCameraFocusAndZoom, addBarcodeItems, stopCamera]);

  async function handleZoomSelect(level: number) {
    setZoomLevel(level);
    zoomRef.current = level;
    const track = trackRef.current;
    if (track) {
      await applyCameraFocusAndZoom(track, level);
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

  function handleSwitchCamera() {
    if (cameraDevices.length < 2) return;
    setCameraIndex((curr) => (curr + 1) % cameraDevices.length);
  }

  async function handleSnapCloseUp(file: File) {
    setSnapping(true);
    setSnapFeedback("Decoding close-up photo...");
    try {
      const items = await decodeBarcodesFromFile(file);
      if (items.length === 0) {
        setSnapFeedback("No barcode found in photo. Hold 15 cm back in good light.");
      } else {
        const added = addBarcodeItems(items);
        setSnapFeedback(
          added > 0
            ? `Added ${added} exact serial(s) from photo!`
            : "That barcode was already scanned."
        );
      }
    } catch {
      setSnapFeedback("Could not decode photo. Please try again.");
    } finally {
      setSnapping(false);
      window.setTimeout(() => setSnapFeedback(null), 3000);
    }
  }

  function removeItem(value: string) {
    seenRef.current.delete(value.toUpperCase());
    setScanned((current) => current.filter((item) => item.value !== value));
  }

  function handleClose() {
    stopCamera();
    onCloseRef.current();
  }

  function handleConfirm() {
    stopCamera();
    onDoneRef.current([...scanned].reverse());
  }

  const videoCssScale = !hasHardwareZoom && zoomLevel > 1 ? zoomLevel : 1;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-neutral-950"
      role="dialog"
      aria-modal="true"
      aria-label="Live barcode and QR scanner"
    >
      {/* Hidden native camera fallback */}
      <input
        ref={snapInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleSnapCloseUp(file);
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
            aria-label="Close scanner"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl active:bg-white/15"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="min-w-0">
            <span className="block truncate text-sm font-semibold leading-tight">
              Barcode / QR Scanner
            </span>
            {engineLabel && (
              <span className="block truncate text-[10px] text-white/60 leading-tight">
                {engineLabel}
              </span>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5 pr-1">
          {cameraDevices.length > 1 && (
            <button
              type="button"
              onClick={handleSwitchCamera}
              aria-label="Switch rear lens"
              title="Switch lens if blurry"
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl active:bg-white/15"
            >
              <SwitchCamera className="h-5 w-5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setSoundEnabled((curr) => !curr)}
            aria-label={soundEnabled ? "Mute beep" : "Unmute beep"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl active:bg-white/15"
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
      </div>

      {/* Camera View */}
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

        {status === "starting" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 text-white">
            <Loader2 className="h-6 w-6 animate-spin" />
            <p className="text-sm font-medium">Starting scanner...</p>
          </div>
        )}

        {status === "error" && (
          <div className="absolute inset-0 flex items-center justify-center bg-white p-6 text-center">
            <div className="max-w-sm">
              <p className="text-base font-semibold text-neutral-950">
                Live Camera Unavailable
              </p>
              <p className="mt-2 text-sm text-neutral-600">{errorMessage}</p>
              <button
                type="button"
                onClick={() => snapInputRef.current?.click()}
                className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 px-5 text-sm font-semibold text-white"
              >
                <Camera className="h-4 w-4" />
                Snap Close-Up Photo
              </button>
            </div>
          </div>
        )}

        {status === "ready" && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
            <div className="relative h-44 w-full max-w-xs rounded-2xl border-2 border-white/85 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]">
              <div className="absolute inset-x-3 top-1/2 h-0.5 -translate-y-1/2 bg-[#DC2626]" />
            </div>

            <p className="mt-4 rounded-full bg-black/70 px-3.5 py-1.5 text-center text-xs font-medium text-white">
              {snapFeedback ||
                (lastFlash
                  ? `Scanned: ${lastFlash}`
                  : "Hold 15 cm back — try 2× zoom for small stickers")}
            </p>

            {/* Zoom Selector Chips */}
            <div className="pointer-events-auto mt-3 inline-flex items-center gap-1 rounded-full bg-black/65 p-1">
              {ZOOM_LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => void handleZoomSelect(level)}
                  className={`min-w-[44px] rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    zoomLevel === level
                      ? "bg-white text-neutral-950"
                      : "text-white/85 hover:text-white"
                  }`}
                >
                  {level}×
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom White Sheet */}
      <div className="shrink-0 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        {scanned.length > 0 && (
          <div className="mb-3 max-h-28 space-y-1.5 overflow-y-auto">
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
                  className="rounded p-1 text-neutral-400 active:bg-red-50 active:text-[#DC2626]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={snapping}
            onClick={() => snapInputRef.current?.click()}
            className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 text-sm font-medium text-neutral-900 active:bg-neutral-100 disabled:opacity-60"
          >
            {snapping ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            <span>Snap Photo</span>
          </button>

          {scanned.length > 0 ? (
            <button
              type="button"
              onClick={handleConfirm}
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white active:bg-neutral-800"
            >
              <Check className="h-4 w-4" />
              Use {scanned.length} {scanned.length === 1 ? "Serial" : "Serials"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="flex h-12 flex-1 items-center justify-center rounded-xl border border-neutral-300 bg-neutral-50 px-4 text-sm font-medium text-neutral-900 active:bg-neutral-100"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
