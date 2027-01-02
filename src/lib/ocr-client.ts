"use client";

import type { LoggerMessage, Worker } from "tesseract.js";
import { extractOcrLabeledSerials } from "./serial-selection";

export type OcrScanMode = "serial" | "document";

export interface OcrProgress {
  label: string;
  percent: number; // 0..100
}

export interface OcrResultOutput {
  text: string;
  confidence: number; // 0..100
  durationMs: number;
  wordConfidences?: Record<string, number>;
}

type AppliedParamProfile =
  | "live-block"
  | "live-line"
  | "serial-auto"
  | "serial-sparse"
  | "document"
  | null;

const SCAN_TIMEOUT_MS = 35_000;
const LIVE_FRAME_TIMEOUT_MS = 10_000;
const SERIAL_WHITELIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:/._ ";

let sharedWorkerPromise: Promise<Worker> | null = null;
let workerReady = false;
let appliedParamProfile: AppliedParamProfile = null;
const progressListeners = new Set<(info: OcrProgress) => void>();
let jobQueue: Promise<unknown> = Promise.resolve();

function emitProgress(info: OcrProgress) {
  for (const listener of progressListeners) {
    listener(info);
  }
}

function formatLoggerStatus(msg: LoggerMessage): OcrProgress {
  const pct = Math.max(0, Math.min(100, Math.round((msg.progress ?? 0) * 100)));
  const raw = (msg.status ?? "").toLowerCase();

  if (raw.includes("loading tesseract") || raw.includes("initializing tesseract")) {
    return { label: "Loading scanner...", percent: Math.round(pct * 0.35) };
  }
  if (raw.includes("loading language")) {
    return { label: "Preparing scanner...", percent: 35 + Math.round(pct * 0.35) };
  }
  if (raw.includes("initializing api")) {
    return { label: "Starting scanner...", percent: 75 };
  }
  if (raw.includes("recognizing")) {
    return { label: "Reading text...", percent: 75 + Math.round(pct * 0.25) };
  }
  return { label: "Preparing...", percent: Math.max(5, pct) };
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(message));
    }, ms);
    promise.then(
      (value) => {
        window.clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function getSharedWorker(): Promise<Worker> {
  if (sharedWorkerPromise) {
    return sharedWorkerPromise;
  }

  workerReady = false;
  appliedParamProfile = null;

  sharedWorkerPromise = (async () => {
    const { createWorker, OEM } = await import("tesseract.js");
    // Disable English dictionary autocorrect so alphanumeric serials (e.g. G0150) aren't rewritten
    const worker = await createWorker(
      "eng",
      OEM.LSTM_ONLY,
      {
        cacheMethod: "write",
        logger: (msg) => {
          emitProgress(formatLoggerStatus(msg));
        },
        errorHandler: () => {
          // Handled through rejected promises / timeout guard
        },
      },
      {
        load_system_dawg: "0",
        load_freq_dawg: "0",
      }
    );
    workerReady = true;
    return worker;
  })();

  try {
    return await withTimeout(
      sharedWorkerPromise,
      SCAN_TIMEOUT_MS,
      "Scanner took too long to load. Check your internet connection and try again."
    );
  } catch (err) {
    sharedWorkerPromise = null;
    workerReady = false;
    appliedParamProfile = null;
    throw err;
  }
}

async function resetSharedWorker() {
  const current = sharedWorkerPromise;
  sharedWorkerPromise = null;
  workerReady = false;
  appliedParamProfile = null;
  if (!current) return;
  try {
    const worker = await current;
    await worker.terminate();
  } catch {
    // Ignore cleanup errors
  }
}

function enqueueJob<T>(fn: () => Promise<T>): Promise<T> {
  const task = jobQueue.then(fn, fn);
  jobQueue = task.catch(() => undefined);
  return task;
}

export function isOcrWorkerReady(): boolean {
  return workerReady;
}

/**
 * Starts loading and caching the browser OCR engine immediately while the camera opens.
 * Never uploads or stores any image.
 */
export function prewarmOcrWorker(onProgress?: (info: OcrProgress) => void): Promise<void> {
  if (workerReady && sharedWorkerPromise) {
    onProgress?.({ label: "Ready", percent: 100 });
    return Promise.resolve();
  }

  return enqueueJob(async () => {
    if (onProgress) progressListeners.add(onProgress);
    try {
      await getSharedWorker();
      onProgress?.({ label: "Ready", percent: 100 });
    } finally {
      if (onProgress) progressListeners.delete(onProgress);
    }
  });
}

function preprocessToGrayscaleCanvas(
  source: ImageBitmap | HTMLCanvasElement,
  sourceWidth: number,
  sourceHeight: number,
  options: { maxSide: number; forceInvert?: boolean; binarize?: boolean; padding?: number }
): { canvas: HTMLCanvasElement; wasDark: boolean } {
  const { maxSide, forceInvert = false, binarize = false, padding = 16 } = options;

  // Upscale tiny serial strips slightly so small fonts are crisp for LSTM recognition
  const longest = Math.max(sourceWidth, sourceHeight);
  const scale =
    longest < 520
      ? Math.min(2.0, 760 / Math.max(1, longest))
      : Math.min(1, maxSide / longest);

  const innerW = Math.max(1, Math.round(sourceWidth * scale));
  const innerH = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = innerW + padding * 2;
  canvas.height = innerH + padding * 2;

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    throw new Error("Could not prepare image.");
  }

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, padding, padding, innerW, innerH);

  const imgData = ctx.getImageData(padding, padding, innerW, innerH);
  const data = imgData.data;
  const totalPixels = innerW * innerH;
  const gray = new Uint8Array(totalPixels);
  const histogram = new Uint32Array(256);

  let sum = 0;
  for (let i = 0; i < totalPixels; i += 1) {
    const p = i * 4;
    const g = Math.round(0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2]);
    gray[i] = g;
    histogram[g] += 1;
    sum += g;
  }

  const mean = sum / Math.max(1, totalPixels);
  const wasDark = mean < 110;
  const shouldInvert = forceInvert || wasDark;

  // 2nd–98th percentile contrast stretch handles glare & dim server rooms
  const lowCut = Math.floor(totalPixels * 0.02);
  const highCut = Math.floor(totalPixels * 0.98);
  let acc = 0;
  let minVal = 0;
  let maxVal = 255;

  for (let i = 0; i < 256; i += 1) {
    acc += histogram[i];
    if (acc >= lowCut) {
      minVal = i;
      break;
    }
  }
  acc = 0;
  for (let i = 255; i >= 0; i -= 1) {
    acc += histogram[i];
    if (acc >= totalPixels - highCut) {
      maxVal = i;
      break;
    }
  }
  const range = Math.max(20, maxVal - minVal);

  // Simple Otsu threshold when binarizing tough faded stickers
  let threshold = 128;
  if (binarize) {
    let sumAll = 0;
    for (let i = 0; i < 256; i += 1) sumAll += i * histogram[i];
    let sumB = 0;
    let wB = 0;
    let maxVar = -1;
    for (let t = 0; t < 256; t += 1) {
      wB += histogram[t];
      if (wB === 0) continue;
      const wF = totalPixels - wB;
      if (wF === 0) break;
      sumB += t * histogram[t];
      const mB = sumB / wB;
      const mF = (sumAll - sumB) / wF;
      const between = wB * wF * (mB - mF) * (mB - mF);
      if (between > maxVar) {
        maxVar = between;
        threshold = t;
      }
    }
  }

  for (let i = 0; i < totalPixels; i += 1) {
    const p = i * 4;
    let v = gray[i];
    if (binarize) {
      v = v >= threshold ? 255 : 0;
    } else {
      v = Math.min(255, Math.max(0, Math.round(((v - minVal) / range) * 255)));
    }
    if (shouldInvert) {
      v = 255 - v;
    }
    data[p] = v;
    data[p + 1] = v;
    data[p + 2] = v;
    data[p + 3] = 255;
  }

  ctx.putImageData(imgData, padding, padding);
  return { canvas, wasDark };
}

function hasAlnumToken(text: string): boolean {
  return /[A-Za-z0-9]{4,}/.test(text);
}

async function applyParamProfile(worker: Worker, profile: Exclude<AppliedParamProfile, null>) {
  if (appliedParamProfile === profile) return;
  const { PSM } = await import("tesseract.js");

  if (profile === "live-block") {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_BLOCK,
      tessedit_char_whitelist: SERIAL_WHITELIST,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
  } else if (profile === "serial-auto") {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      tessedit_char_whitelist: SERIAL_WHITELIST,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
  } else if (profile === "serial-sparse") {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: SERIAL_WHITELIST,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
  } else if (profile === "live-line") {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.SINGLE_LINE,
      tessedit_char_whitelist: SERIAL_WHITELIST,
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
  } else {
    await worker.setParameters({
      tessedit_pageseg_mode: PSM.AUTO,
      tessedit_char_whitelist: "",
      preserve_interword_spaces: "1",
      user_defined_dpi: "300",
    });
  }
  appliedParamProfile = profile;
}

function extractWordConfidences(
  blocks: Array<{
    paragraphs?: Array<{
      lines?: Array<{
        words?: Array<{ text?: string; confidence?: number }>;
      }>;
    }>;
  }> | null
): Record<string, number> {
  const map: Record<string, number> = {};
  if (!Array.isArray(blocks)) return map;

  for (const block of blocks) {
    for (const para of block.paragraphs ?? []) {
      for (const line of para.lines ?? []) {
        for (const word of line.words ?? []) {
          const raw = (word.text ?? "")
            .trim()
            .replace(/^[:;,#.\-–—\s]+|[:;,#.\-–—\s]+$/g, "")
            .toUpperCase();
          if (!raw) continue;
          const conf = Number(word.confidence ?? 0);
          if (!(raw in map) || conf > map[raw]) {
            map[raw] = conf;
          }
        }
      }
    }
  }
  return map;
}

/**
 * Fast single-pass scan directly on an in-memory cropped canvas for hands-free live scanning.
 * Skips JPEG encode/decode and skips redundant parameter updates so each frame finishes quickly.
 * Returns per-word confidences so noisy bars around a serial don't mask a high-confidence read.
 */
export function scanSerialFrame(
  sourceCanvas: HTMLCanvasElement,
  options?: { binarize?: boolean; singleLine?: boolean }
): Promise<OcrResultOutput> {
  return enqueueJob(async () => {
    const started = performance.now();
    try {
      const worker = await getSharedWorker();
      const profile: Exclude<AppliedParamProfile, null> = options?.singleLine
        ? "live-line"
        : "live-block";
      await applyParamProfile(worker, profile);

      const { canvas } = preprocessToGrayscaleCanvas(
        sourceCanvas,
        sourceCanvas.width,
        sourceCanvas.height,
        {
          maxSide: 1080,
          binarize: Boolean(options?.binarize),
          padding: 16,
        }
      );

      const result = await withTimeout(
        worker.recognize(canvas, {}, { text: true, blocks: true }),
        LIVE_FRAME_TIMEOUT_MS,
        "Live scan frame timed out."
      );

      return {
        text: (result.data.text ?? "").trim(),
        confidence: Number(result.data.confidence ?? 0),
        durationMs: Math.round(performance.now() - started),
        wordConfidences: extractWordConfidences(result.data.blocks),
      };
    } catch (err) {
      if (err instanceof Error && /too long|timed out/i.test(err.message)) {
        await resetSharedWorker();
      }
      throw err;
    }
  });
}

async function executeOcr(
  file: File,
  mode: OcrScanMode,
  highAccuracy: boolean,
  onProgress?: (info: OcrProgress) => void
): Promise<OcrResultOutput> {
  const started = performance.now();
  if (onProgress) progressListeners.add(onProgress);
  onProgress?.({ label: "Preparing photo...", percent: 8 });

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const worker = await getSharedWorker();

    if (mode === "serial") {
      // Pass 1: contrast-stretched grayscale + PSM.AUTO handles uneven lighting,
      // shadows, logos, and multi-column stickers far better than Otsu + SINGLE_BLOCK.
      const { canvas: primaryCanvas, wasDark } = preprocessToGrayscaleCanvas(
        bitmap,
        bitmap.width,
        bitmap.height,
        {
          maxSide: highAccuracy ? 1800 : 1400,
          binarize: false,
          padding: 24,
        }
      );

      await applyParamProfile(worker, "serial-auto");

      const first = await withTimeout(
        worker.recognize(primaryCanvas),
        SCAN_TIMEOUT_MS,
        "Reading took too long. Move closer with better light and try again."
      );

      let bestText = (first.data.text ?? "").trim();
      let bestConfidence = Number(first.data.confidence ?? 0);
      const firstLabeled = extractOcrLabeledSerials(bestText);

      // Pass 2: if no labeled serial found (or low confidence), retry with SPARSE_TEXT
      // and Otsu binarization so faded labels and text next to barcodes stand out.
      if (firstLabeled.length === 0 || bestConfidence < 72 || !hasAlnumToken(bestText)) {
        onProgress?.({ label: "Sharpening text...", percent: 82 });

        await applyParamProfile(worker, "serial-sparse");

        const { canvas: altCanvas } = preprocessToGrayscaleCanvas(
          bitmap,
          bitmap.width,
          bitmap.height,
          {
            maxSide: highAccuracy ? 1600 : 1400,
            forceInvert: wasDark,
            binarize: true,
            padding: 24,
          }
        );

        const second = await withTimeout(
          worker.recognize(altCanvas),
          SCAN_TIMEOUT_MS,
          "Reading took too long. Please try again."
        );

        const secondText = (second.data.text ?? "").trim();
        const secondConfidence = Number(second.data.confidence ?? 0);
        const secondLabeled = extractOcrLabeledSerials(secondText);

        if (secondLabeled.length > 0 && firstLabeled.length === 0) {
          bestText = secondText;
          bestConfidence = secondConfidence;
        } else if (secondLabeled.length > 0 && firstLabeled.length > 0) {
          const uniqueLines = Array.from(
            new Set(
              `${bestText}\n${secondText}`
                .split(/\r?\n/)
                .map((line) => line.trim())
                .filter(Boolean)
            )
          );
          bestText = uniqueLines.join("\n");
          bestConfidence = Math.max(bestConfidence, secondConfidence);
        } else if (
          (hasAlnumToken(secondText) && !hasAlnumToken(bestText)) ||
          (firstLabeled.length === 0 &&
            hasAlnumToken(secondText) &&
            secondConfidence > bestConfidence)
        ) {
          bestText = secondText;
          bestConfidence = secondConfidence;
        }
      }

      onProgress?.({ label: "Done", percent: 100 });
      return {
        text: bestText,
        confidence: bestConfidence,
        durationMs: Math.round(performance.now() - started),
      };
    }

    // Document / full label mode (no whitelist so ₹, lowercase, punctuation read cleanly)
    const { canvas } = preprocessToGrayscaleCanvas(
      bitmap,
      bitmap.width,
      bitmap.height,
      {
        maxSide: highAccuracy ? 1800 : 1400,
        binarize: highAccuracy,
        padding: 16,
      }
    );

    await applyParamProfile(worker, "document");

    const result = await withTimeout(
      worker.recognize(canvas),
      SCAN_TIMEOUT_MS,
      "Reading took too long. Try a closer, clearer photo."
    );

    onProgress?.({ label: "Done", percent: 100 });
    return {
      text: (result.data.text ?? "").trim(),
      confidence: Number(result.data.confidence ?? 0),
      durationMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    if (err instanceof Error && /too long/i.test(err.message)) {
      await resetSharedWorker();
    }
    throw err;
  } finally {
    bitmap?.close();
    if (onProgress) progressListeners.delete(onProgress);
  }
}

/**
 * Runs Tesseract.js strictly in-memory inside the browser.
 * Serializes calls through a single reused Web Worker so mobile memory stays low.
 * Never uploads or stores the image anywhere.
 */
export function runBrowserOcr(
  file: File,
  options: {
    mode: OcrScanMode;
    highAccuracy?: boolean;
    onProgress?: (info: OcrProgress) => void;
  }
): Promise<OcrResultOutput> {
  return enqueueJob(() =>
    executeOcr(
      file,
      options.mode,
      Boolean(options.highAccuracy),
      options.onProgress
    )
  );
}
