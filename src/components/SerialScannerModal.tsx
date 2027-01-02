"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Keyboard,
  Loader2,
  RotateCcw,
  ScanText,
  SwitchCamera,
  X,
} from "lucide-react";
import {
  prewarmBarcodeReader,
  readAllBarcodesFromCanvas,
  readAllBarcodesFromFile,
  type DecodedBarcodeItem,
} from "@/lib/barcode-reader";
import { runBrowserOcr, scanSerialFrame, type OcrProgress } from "@/lib/ocr-client";
import {
  buildSavedSerialSet,
  cleanSerialValue,
  filterOcrSerialCandidates,
  isDuplicateSerial,
  selectSerialFromScan,
  validateSerialLengthError,
  type ExcludedCodeItem,
  type SerialCandidateItem,
} from "@/lib/serial-selection";
import { createClient } from "@/lib/supabase/client";
import { getReadableError } from "@/lib/utils";
import { validateUploadFile } from "@/lib/validators";

export type SaveSerialResult =
  | { ok: true }
  | { ok: false; error: string; duplicate?: boolean };

interface SerialScannerModalProps {
  open: boolean;
  knownModel?: string | null;
  existingSerials?: Iterable<string | null | undefined>;
  onClose: () => void;
  onSaveSerials: (serials: string[]) => Promise<SaveSerialResult> | SaveSerialResult;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

function playFeedbackTone(kind: "success" | "warn") {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(kind === "success" ? 70 : [70, 50, 70]);
    }
  } catch {
    // Ignore unsupported vibration
  }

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
    osc.frequency.value = kind === "success" ? 1046 : 320;
    gain.gain.value = kind === "success" ? 0.08 : 0.1;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (kind === "success" ? 0.09 : 0.14));
    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 240);
  } catch {
    // Ignore silent-mode / autoplay restrictions
  }
}

function getAmbiguousChars(text: string): string[] {
  const pairs: Array<[RegExp, string]> = [
    [/[0O]/i, "0/O"],
    [/[1I]/i, "1/I"],
    [/[5S]/i, "5/S"],
    [/[8B]/i, "8/B"],
    [/[2Z]/i, "2/Z"],
  ];
  return pairs.filter(([re]) => re.test(text)).map(([, label]) => label);
}

/**
 * Crops the live <video> pixel-for-pixel to the visible scan frame,
 * accounting for object-cover cropping on portrait phones and CSS zoom.
 */
function cropGuideBoxCanvas(
  video: HTMLVideoElement,
  guideBox: HTMLDivElement | null,
  maxWidth: number
): HTMLCanvasElement | null {
  if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;

  const vw = video.videoWidth;
  const vh = video.videoHeight;
  let sx = vw * 0.04;
  let sy = vh * 0.18;
  let sw = vw * 0.92;
  let sh = vh * 0.64;

  if (guideBox) {
    const videoRect = video.getBoundingClientRect();
    const boxRect = guideBox.getBoundingClientRect();
    if (
      videoRect.width > 0 &&
      videoRect.height > 0 &&
      boxRect.width > 0 &&
      boxRect.height > 0
    ) {
      const videoAspect = vw / vh;
      const elemAspect = videoRect.width / videoRect.height;

      let renderW: number;
      let renderH: number;
      let offsetX: number;
      let offsetY: number;

      if (videoAspect > elemAspect) {
        renderH = videoRect.height;
        renderW = renderH * videoAspect;
        offsetX = (videoRect.width - renderW) / 2;
        offsetY = 0;
      } else {
        renderW = videoRect.width;
        renderH = renderW / videoAspect;
        offsetX = 0;
        offsetY = (videoRect.height - renderH) / 2;
      }

      const scaleX = vw / renderW;
      const scaleY = vh / renderH;
      const padX = boxRect.width * 0.05;
      const padY = boxRect.height * 0.05;

      const rawSx = (boxRect.left - padX - videoRect.left - offsetX) * scaleX;
      const rawSy = (boxRect.top - padY - videoRect.top - offsetY) * scaleY;
      const rawSw = (boxRect.width + padX * 2) * scaleX;
      const rawSh = (boxRect.height + padY * 2) * scaleY;

      sx = Math.max(0, Math.min(vw - 10, rawSx));
      sy = Math.max(0, Math.min(vh - 10, rawSy));
      sw = Math.max(10, Math.min(vw - sx, rawSw));
      sh = Math.max(10, Math.min(vh - sy, rawSh));
    }
  }

  const targetW = Math.max(1, Math.min(maxWidth, Math.round(sw)));
  const targetH = Math.max(1, Math.round(sh * (targetW / sw)));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
  return canvas;
}

async function checkSavedSerialDuplicate(
  candidate: string,
  localExisting?: Iterable<string | null | undefined>
): Promise<{ duplicate: boolean; lookupFailed: boolean }> {
  const localSet = buildSavedSerialSet(localExisting ?? []);
  if (isDuplicateSerial(candidate, localSet)) {
    return { duplicate: true, lookupFailed: false };
  }

  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("hardware_entries")
      .select("serial_numbers")
      .not("serial_numbers", "is", null);

    if (error) {
      return { duplicate: false, lookupFailed: true };
    }

    const dbSet = buildSavedSerialSet(
      ((data ?? []) as Array<{ serial_numbers: string | null }>).map(
        (row) => row.serial_numbers
      )
    );
    return {
      duplicate: isDuplicateSerial(candidate, dbSet),
      lookupFailed: false,
    };
  } catch {
    return { duplicate: false, lookupFailed: true };
  }
}

export function SerialScannerModal({
  open,
  knownModel,
  existingSerials,
  onClose,
  onSaveSerials,
}: SerialScannerModalProps) {
  if (!open) return null;
  return (
    <SerialScannerModalInner
      knownModel={knownModel}
      existingSerials={existingSerials}
      onClose={onClose}
      onSaveSerials={onSaveSerials}
    />
  );
}

function SerialScannerModalInner({
  knownModel,
  existingSerials,
  onClose,
  onSaveSerials,
}: Omit<SerialScannerModalProps, "open">) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const guideBoxRef = useRef<HTMLDivElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  const onSaveRef = useRef(onSaveSerials);
  const existingRef = useRef(existingSerials);
  const knownModelRef = useRef(knownModel);
  const previewUrlRef = useRef<string | null>(null);
  const hardwareZoomRef = useRef(false);
  const zoomRef = useRef<number>(1);
  const loopRunIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    onCloseRef.current = onClose;
    onSaveRef.current = onSaveSerials;
    existingRef.current = existingSerials;
    knownModelRef.current = knownModel;
  }, [onClose, onSaveSerials, existingSerials, knownModel]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      loopRunIdRef.current += 1;
    };
  }, []);

  const [step, setStep] = useState<"capture" | "processing" | "review">("capture");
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

  const [liveStatus, setLiveStatus] = useState<{
    kind: "scanning" | "checking" | "locked" | "warn";
    text: string;
  }>({ kind: "scanning", text: "Point at serial number label" });

  const [progress, setProgress] = useState<OcrProgress>({
    label: "Reading label...",
    percent: 0,
  });
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<SerialCandidateItem[]>([]);
  const [excluded, setExcluded] = useState<ExcludedCodeItem[]>([]);
  const [showExcluded, setShowExcluded] = useState(false);
  const [serialInput, setSerialInput] = useState("");
  const [reviewSource, setReviewSource] = useState<
    "barcode_pick" | "ocr" | "manual" | "duplicate" | "save_error"
  >("barcode_pick");
  const [reviewMessage, setReviewMessage] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [isDuplicateError, setIsDuplicateError] = useState(false);
  const [saving, setSaving] = useState(false);

  const stopCamera = useCallback(() => {
    loopRunIdRef.current += 1;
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

  const clearPreview = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
  }, []);

  const setPreviewFromBlob = useCallback((blob: Blob) => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    const nextUrl = URL.createObjectURL(blob);
    previewUrlRef.current = nextUrl;
    setPreviewUrl(nextUrl);
  }, []);

  const saveCandidateValue = useCallback(
    async (
      rawSerial: string,
      context?: {
        candidates?: SerialCandidateItem[];
        excluded?: ExcludedCodeItem[];
        source?: "barcode_pick" | "ocr" | "manual";
      }
    ) => {
      const cleaned = cleanSerialValue(rawSerial);
      const lengthErr = validateSerialLengthError(cleaned);
      if (lengthErr) {
        playFeedbackTone("warn");
        if (context?.candidates) setCandidates(context.candidates);
        if (context?.excluded) setExcluded(context.excluded);
        setSerialInput(cleaned);
        setReviewError(lengthErr);
        setIsDuplicateError(false);
        setReviewSource(context?.source ?? "manual");
        setStep("review");
        return;
      }

      setSaving(true);
      setReviewError(null);
      setIsDuplicateError(false);

      try {
        const dup = await checkSavedSerialDuplicate(cleaned, existingRef.current);
        if (!mountedRef.current) return;

        if (dup.duplicate) {
          playFeedbackTone("warn");
          stopCamera();
          setHasHardwareZoom(false);
          if (context?.candidates) setCandidates(context.candidates);
          if (context?.excluded) setExcluded(context.excluded);
          setSerialInput(cleaned);
          setReviewSource("duplicate");
          setIsDuplicateError(true);
          setReviewError("Already scanned");
          setStep("review");
          return;
        }

        const result = await onSaveRef.current([cleaned]);
        if (!mountedRef.current) return;

        if (!result.ok) {
          playFeedbackTone("warn");
          stopCamera();
          setHasHardwareZoom(false);
          if (context?.candidates) setCandidates(context.candidates);
          if (context?.excluded) setExcluded(context.excluded);
          setSerialInput(cleaned);
          setIsDuplicateError(Boolean(result.duplicate));
          setReviewSource(result.duplicate ? "duplicate" : "save_error");
          setReviewError(result.duplicate ? "Already scanned" : result.error);
          setStep("review");
          return;
        }

        playFeedbackTone("success");
        stopCamera();
        setHasHardwareZoom(false);
        onCloseRef.current();
      } catch (err) {
        if (!mountedRef.current) return;
        playFeedbackTone("warn");
        stopCamera();
        setHasHardwareZoom(false);
        if (context?.candidates) setCandidates(context.candidates);
        if (context?.excluded) setExcluded(context.excluded);
        setSerialInput(cleaned);
        setReviewSource("save_error");
        setIsDuplicateError(false);
        setReviewError(`Could not save: ${getReadableError(err)}`);
        setStep("review");
      } finally {
        if (mountedRef.current) {
          setSaving(false);
        }
      }
    },
    [stopCamera]
  );

  const openReviewWithCandidates = useCallback(
    (params: {
      source: "barcode_pick" | "ocr" | "manual";
      candidates: SerialCandidateItem[];
      excluded: ExcludedCodeItem[];
      serial?: string;
      message?: string | null;
      error?: string | null;
    }) => {
      stopCamera();
      setHasHardwareZoom(false);
      setCandidates(params.candidates);
      setExcluded(params.excluded);
      setShowExcluded(false);
      setSerialInput(params.serial ?? "");
      setReviewSource(params.source);
      setReviewMessage(params.message ?? null);
      setReviewError(params.error ?? null);
      setIsDuplicateError(false);
      setStep("review");
    },
    [stopCamera]
  );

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

  // Pre-warm self-hosted zxing-wasm reader immediately when modal opens
  useEffect(() => {
    void prewarmBarcodeReader().catch(() => {
      // Handled gracefully during scan / fallback
    });
  }, []);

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
        setCameraError("Use Take Photo, Pick Photo, or Type Manually below.");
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
            ? "Camera permission blocked. Use Take Photo, Pick Photo, or Type Manually."
            : "Camera unavailable. Use Take Photo, Pick Photo, or Type Manually."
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

  // Live multi-barcode scanner loop (zxing-wasm -> labels -> optional OCR label match)
  useEffect(() => {
    if (step !== "capture" || cameraState !== "ready") return;

    const runId = loopRunIdRef.current + 1;
    loopRunIdRef.current = runId;
    const isActive = () => mountedRef.current && loopRunIdRef.current === runId;

    const sleep = (ms: number) =>
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, ms);
      });

    async function runLoop() {
      try {
        await prewarmBarcodeReader();
      } catch {
        if (isActive()) {
          setLiveStatus({
            kind: "warn",
            text: "Live scanner unavailable. Use Take Photo or Type.",
          });
        }
        return;
      }

      if (!isActive()) return;
      setLiveStatus({ kind: "scanning", text: "Point at serial number label" });

      let seenUnlabeledFrames = 0;
      let accumulatedCodes = new Map<string, DecodedBarcodeItem>();

      while (isActive()) {
        const video = videoRef.current;
        if (!video || video.readyState < 2) {
          await sleep(140);
          continue;
        }

        const cropCanvas = cropGuideBoxCanvas(video, guideBoxRef.current, 1280);
        if (!cropCanvas) {
          await sleep(140);
          continue;
        }

        let decoded: DecodedBarcodeItem[] = [];
        try {
          decoded = await readAllBarcodesFromCanvas(cropCanvas);
        } catch {
          await sleep(220);
          continue;
        }

        if (!isActive()) return;

        if (decoded.length === 0) {
          if (seenUnlabeledFrames > 0) {
            seenUnlabeledFrames = 0;
            accumulatedCodes = new Map();
          }
          setLiveStatus({ kind: "scanning", text: "Point at serial number label" });
          await sleep(160);
          continue;
        }

        // Accumulate across quick frames so adjacent codes on the same box are captured together
        for (const item of decoded) {
          accumulatedCodes.set(`${item.format}:${item.text}`, item);
        }
        const allSeen = Array.from(accumulatedCodes.values());
        const selection = selectSerialFromScan(allSeen, {
          knownModel: knownModelRef.current,
        });

        // Rule 3a: Exactly one serial confirmed by internal barcode label / GS1 AI 21
        if (selection.status === "auto") {
          const blob = await new Promise<Blob | null>((resolve) =>
            cropCanvas.toBlob(resolve, "image/jpeg", 0.9)
          );
          if (blob && isActive()) setPreviewFromBlob(blob);

          setLiveStatus({
            kind: "locked",
            text: `Found: ${selection.serial.value}`,
          });
          await saveCandidateValue(selection.serial.value, {
            candidates: selection.candidates,
            excluded: selection.excluded,
            source: "barcode_pick",
          });
          return;
        }

        if (selection.status === "ocr_fallback") {
          seenUnlabeledFrames = 0;
          setLiveStatus({
            kind: "warn",
            text: "Skipped non-serial code — point at S/N label",
          });
          await sleep(220);
          continue;
        }

        seenUnlabeledFrames += 1;
        setLiveStatus({
          kind: "checking",
          text: `Found ${selection.candidates.length} code${selection.candidates.length === 1 ? "" : "s"} — checking label...`,
        });

        // Wait 1 extra quick frame so neighboring barcodes finish entering the frame
        if (seenUnlabeledFrames < 2) {
          await sleep(200);
          continue;
        }

        const blob = await new Promise<Blob | null>((resolve) =>
          cropCanvas.toBlob(resolve, "image/jpeg", 0.92)
        );
        if (blob && isActive()) setPreviewFromBlob(blob);

        // Rule 3b: if barcodes have no internal label, check OCR text next to S/N / Serial No / Service Tag
        if (selection.reason === "unlabeled_barcodes") {
          setLiveStatus({
            kind: "checking",
            text: "Matching printed S/N label...",
          });

          let ocrText = "";
          try {
            const ocr = await scanSerialFrame(cropCanvas, {
              binarize: false,
              singleLine: false,
            });
            ocrText = ocr.text;
          } catch {
            // Fall through to manual candidate pick without guessing
          }

          if (!isActive()) return;

          const matchedSelection = selectSerialFromScan(allSeen, {
            ocrText,
            knownModel: knownModelRef.current,
          });

          if (matchedSelection.status === "auto") {
            setLiveStatus({
              kind: "locked",
              text: `Matched: ${matchedSelection.serial.value}`,
            });
            await saveCandidateValue(matchedSelection.serial.value, {
              candidates: matchedSelection.candidates,
              excluded: matchedSelection.excluded,
              source: "barcode_pick",
            });
            return;
          }

          playFeedbackTone("warn");
          openReviewWithCandidates({
            source: "barcode_pick",
            candidates: matchedSelection.candidates,
            excluded: matchedSelection.excluded,
            message:
              matchedSelection.candidates.length === 1
                ? "Serial label wasn't confirmed. Tap to pick if this is the serial number."
                : "Multiple codes found. Tap the serial number.",
          });
          return;
        }

        // Multiple confirmed labeled serials — always ask the user to tap
        playFeedbackTone("warn");
        openReviewWithCandidates({
          source: "barcode_pick",
          candidates: selection.candidates,
          excluded: selection.excluded,
          message: "Multiple serial labels found. Tap the right one.",
        });
        return;
      }
    }

    void runLoop();

    return () => {
      loopRunIdRef.current += 1;
    };
  }, [
    step,
    cameraState,
    openReviewWithCandidates,
    saveCandidateValue,
    setPreviewFromBlob,
  ]);

  async function processFileScan(file: File) {
    loopRunIdRef.current += 1;

    if (!file.type.startsWith("image/")) {
      openReviewWithCandidates({
        source: "manual",
        candidates: [],
        excluded: [],
        error: "Choose a clear photo (JPG, PNG, or WebP).",
      });
      return;
    }

    const sizeErr = validateUploadFile(file);
    if (sizeErr) {
      openReviewWithCandidates({
        source: "manual",
        candidates: [],
        excluded: [],
        error: sizeErr,
      });
      return;
    }

    stopCamera();
    setHasHardwareZoom(false);
    setPreviewFromBlob(file);
    setProgress({ label: "Reading serial number...", percent: 15 });
    setStep("processing");

    try {
      const decoded = await readAllBarcodesFromFile(file);
      let selection = selectSerialFromScan(decoded, {
        knownModel: knownModelRef.current,
      });

      if (selection.status === "auto") {
        await saveCandidateValue(selection.serial.value, {
          candidates: selection.candidates,
          excluded: selection.excluded,
          source: "barcode_pick",
        });
        return;
      }

      setProgress({ label: "Reading printed text...", percent: 35 });
      const ocrOutput = await runBrowserOcr(file, {
        mode: "serial",
        highAccuracy: true,
        onProgress: (info) => setProgress(info),
      });

      if (selection.status === "pick" && selection.reason === "unlabeled_barcodes") {
        selection = selectSerialFromScan(decoded, {
          ocrText: ocrOutput.text,
          knownModel: knownModelRef.current,
        });

        if (selection.status === "auto") {
          await saveCandidateValue(selection.serial.value, {
            candidates: selection.candidates,
            excluded: selection.excluded,
            source: "barcode_pick",
          });
          return;
        }
      }

      if (selection.status === "pick") {
        playFeedbackTone("warn");
        openReviewWithCandidates({
          source: "barcode_pick",
          candidates: selection.candidates,
          excluded: selection.excluded,
          message:
            selection.candidates.length === 1
              ? "Serial label wasn't confirmed. Tap to pick if this is the serial."
              : "Tap the serial number from the list below.",
        });
        return;
      }

      const filteredOcr = filterOcrSerialCandidates(ocrOutput.text, {
        knownModel: knownModelRef.current,
      });
      const ocrCandidates: SerialCandidateItem[] = [
        ...filteredOcr.labeled.map((value) => ({
          value,
          format: "OCR",
          source: "barcode_unlabeled" as const,
          detail: "S/N label",
        })),
        ...filteredOcr.unlabeled.map((value) => ({
          value,
          format: "OCR",
          source: "barcode_unlabeled" as const,
          detail: "Unlabeled text",
        })),
      ].slice(0, 6);

      // Only pre-fill automatically when exactly one explicitly labeled S/N is found.
      // Never silently pre-fill unlabeled text or multiple candidates.
      const prefilled =
        filteredOcr.labeled.length === 1 ? filteredOcr.labeled[0] : "";
      const reviewNote =
        filteredOcr.labeled.length === 1
          ? "Check the serial number against the photo before confirming."
          : filteredOcr.labeled.length > 1
          ? "Multiple S/N labels found. Tap the right one."
          : ocrCandidates.length > 0
          ? "No labeled S/N found. Tap a value or type it carefully."
          : "Could not read a serial number. Type it manually or retake a closer photo.";

      playFeedbackTone("warn");
      openReviewWithCandidates({
        source: "ocr",
        candidates: ocrCandidates,
        excluded: selection.excluded,
        serial: prefilled,
        message: reviewNote,
      });
    } catch (err) {
      openReviewWithCandidates({
        source: "manual",
        candidates: [],
        excluded: [],
        error: `Could not read photo: ${getReadableError(err)}`,
      });
    }
  }

  function handleOpenManual() {
    clearPreview();
    openReviewWithCandidates({
      source: "manual",
      candidates: [],
      excluded: [],
      serial: "",
      message: "Enter the serial number (5–30 characters, letters, numbers, - or /).",
    });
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

  function handleRescan() {
    clearPreview();
    setCandidates([]);
    setExcluded([]);
    setShowExcluded(false);
    setSerialInput("");
    setReviewMessage(null);
    setReviewError(null);
    setIsDuplicateError(false);
    setLiveStatus({ kind: "scanning", text: "Point at serial number label" });
    setStep("capture");
  }

  const videoCssScale = !hasHardwareZoom && zoomLevel > 1 ? zoomLevel : 1;
  const ambiguous = getAmbiguousChars(serialInput);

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
          if (file) void processFileScan(file);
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
          if (file) void processFileScan(file);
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

      {/* Capture Step */}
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
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-5">
                <div
                  ref={guideBoxRef}
                  className={`aspect-4/3 w-full max-w-md rounded-2xl border-2 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] transition-colors duration-150 ${
                    liveStatus.kind === "locked"
                      ? "border-emerald-400"
                      : liveStatus.kind === "warn"
                      ? "border-amber-300"
                      : "border-white"
                  }`}
                />
                <div
                  className={`mt-4 inline-flex max-w-full items-center gap-2 rounded-full px-3.5 py-1.5 text-center text-xs font-medium ${
                    liveStatus.kind === "locked"
                      ? "bg-emerald-500 text-white"
                      : liveStatus.kind === "warn"
                      ? "bg-amber-500 text-white"
                      : "bg-black/75 text-white"
                  }`}
                >
                  {liveStatus.kind === "checking" && (
                    <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                  )}
                  {liveStatus.kind === "scanning" && (
                    <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-white" />
                  )}
                  {liveStatus.kind === "locked" && (
                    <Check className="h-3.5 w-3.5 shrink-0" />
                  )}
                  {liveStatus.kind === "warn" && (
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span className="truncate">{liveStatus.text}</span>
                </div>

                <div className="pointer-events-auto mt-3 inline-flex items-center gap-1 rounded-full bg-black/65 p-1">
                  {ZOOM_LEVELS.map((level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => void handleZoomSelect(level)}
                      className={`min-w-11 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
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

          <div className="shrink-0 space-y-2 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-neutral-950 px-3 text-sm font-semibold text-white active:bg-neutral-800"
              >
                <Camera className="h-4 w-4" />
                Take Photo
              </button>
              <button
                type="button"
                onClick={handleOpenManual}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3 text-sm font-semibold text-neutral-900 active:bg-neutral-100"
              >
                <Keyboard className="h-4 w-4" />
                Type Manually
              </button>
            </div>

            <button
              type="button"
              onClick={() => galleryInputRef.current?.click()}
              className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-xs font-medium text-neutral-900 active:bg-neutral-100"
            >
              <ImagePlus className="h-4 w-4" />
              Pick Photo
            </button>
            <p className="text-center text-[11px] text-neutral-500">
              Point at the S/N label or use Take Photo. Images are never saved.
            </p>
          </div>
        </>
      )}

      {/* Processing Step */}
      {step === "processing" && (
        <div className="flex flex-1 flex-col items-center justify-center bg-white p-6 text-center">
          {previewUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={previewUrl}
              alt="Captured label"
              className="mb-5 max-h-48 w-auto max-w-full rounded-xl border border-neutral-200 object-contain"
            />
          )}
          <Loader2 className="h-6 w-6 animate-spin text-neutral-950" />
          <p className="mt-3 text-sm font-semibold text-neutral-950">
            {progress.label} {progress.percent > 0 ? `${progress.percent}%` : ""}
          </p>
          <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full bg-neutral-200">
            <div
              style={{ width: `${Math.max(6, progress.percent)}%` }}
              className="h-full rounded-full bg-neutral-950 transition-[width] duration-150"
            />
          </div>
          <p className="mt-2 text-xs text-neutral-500">
            Not saved or uploaded anywhere.
          </p>
        </div>
      )}

      {/* Review / Pick / Manual / Duplicate / Retry Step */}
      {step === "review" && (
        <div className="flex flex-1 flex-col overflow-hidden bg-white">
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {previewUrl && (
              <div className="overflow-hidden rounded-xl border-2 border-neutral-300 bg-neutral-100 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewUrl}
                  alt="Scanned label preview"
                  className="mx-auto max-h-44 w-full rounded object-contain"
                />
              </div>
            )}

            {reviewError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-red-300 bg-red-50 px-3.5 py-3 text-sm font-semibold text-red-900"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#DC2626]" />
                <div>
                  <p>{reviewError}</p>
                  {isDuplicateError && (
                    <p className="mt-0.5 text-xs font-normal text-red-800">
                      This serial number is already saved.
                    </p>
                  )}
                </div>
              </div>
            )}

            {!reviewError && reviewMessage && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-800">
                {reviewMessage}
              </div>
            )}

            {reviewSource === "ocr" && serialInput.trim() && ambiguous.length > 0 && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                Check look-alike characters ({ambiguous.join(", ")}) against the photo above.
              </div>
            )}

            {candidates.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                  Tap the Serial Number
                </p>
                <div className="space-y-2">
                  {candidates.map((cand) => {
                    const selected =
                      cleanSerialValue(serialInput).toUpperCase() ===
                      cand.value.toUpperCase();
                    return (
                      <button
                        key={`${cand.format}:${cand.value}`}
                        type="button"
                        onClick={() => {
                          setSerialInput(cand.value);
                          setReviewError(null);
                          setIsDuplicateError(false);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-left transition ${
                          selected
                            ? "border-neutral-950 bg-neutral-950 text-white"
                            : "border-neutral-300 bg-white text-neutral-950 active:bg-neutral-100"
                        }`}
                      >
                        <span className="break-all font-mono text-sm font-semibold">
                          {cand.value}
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            selected
                              ? "bg-white/20 text-white"
                              : "bg-neutral-100 text-neutral-700"
                          }`}
                        >
                          {cand.detail}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="scanned-serial-input"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-neutral-500"
              >
                Serial Number (5–30 chars)
              </label>
              <input
                id="scanned-serial-input"
                type="text"
                value={serialInput}
                onChange={(e) => {
                  setSerialInput(e.target.value);
                  setReviewError(null);
                  setIsDuplicateError(false);
                }}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="Type or select serial number"
                className="h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 font-mono text-lg font-semibold tracking-wider text-neutral-950 focus:border-neutral-950 focus:outline-none focus:ring-1 focus:ring-neutral-950"
              />
            </div>

            {excluded.length > 0 && (
              <div className="rounded-lg border border-neutral-200 bg-neutral-50">
                <button
                  type="button"
                  onClick={() => setShowExcluded((curr) => !curr)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-xs font-semibold text-neutral-700"
                >
                  <span>Skipped non-serial codes ({excluded.length})</span>
                  {showExcluded ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
                {showExcluded && (
                  <ul className="divide-y divide-neutral-200 border-t border-neutral-200 px-3 py-1">
                    {excluded.map((item, idx) => (
                      <li
                        key={`${item.format}:${item.rawValue}:${idx}`}
                        className="flex items-center justify-between gap-2 py-2 text-[11px]"
                      >
                        <span className="break-all font-mono text-neutral-700">
                          {item.rawValue}
                        </span>
                        <span className="shrink-0 rounded bg-neutral-200 px-1.5 py-0.5 font-medium text-neutral-800">
                          {item.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2 border-t border-neutral-200 bg-white px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              disabled={saving}
              onClick={handleRescan}
              className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-900 active:bg-neutral-100 disabled:opacity-50"
            >
              <RotateCcw className="h-4 w-4" />
              Rescan
            </button>
            <button
              type="button"
              disabled={saving || !serialInput.trim()}
              onClick={() =>
                void saveCandidateValue(serialInput, {
                  candidates,
                  excluded,
                  source: reviewSource === "ocr" ? "ocr" : "manual",
                })
              }
              className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-neutral-950 px-4 text-sm font-semibold text-white active:bg-neutral-800 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              {saving
                ? "Checking..."
                : reviewSource === "save_error"
                ? "Retry Save"
                : "Confirm Serial"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
