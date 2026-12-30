"use client";

import type { DecodedBarcode } from "./ocr-parser";

export const HARDWARE_BARCODE_FORMATS = [
  "code_128",
  "code_39",
  "code_93",
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "itf",
  "qr_code",
  "data_matrix",
  "pdf417",
] as const;

type BarcodeFormatName = (typeof HARDWARE_BARCODE_FORMATS)[number];

interface DetectedBarcode {
  rawValue?: string;
  format?: string;
}

interface DetectorLike {
  detect(source: HTMLCanvasElement | HTMLVideoElement | ImageBitmap): Promise<DetectedBarcode[]>;
}

interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): DetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export interface HybridBarcodeScanner {
  detect: (source: HTMLCanvasElement | HTMLVideoElement | ImageBitmap) => Promise<DecodedBarcode[]>;
  detectWithWasm: (source: HTMLCanvasElement | ImageBitmap) => Promise<DecodedBarcode[]>;
  engine: "native" | "wasm";
}

let wasmDetectorPromise: Promise<DetectorLike> | null = null;
let nativeDetectorPromise: Promise<DetectorLike | null> | null = null;

function getNativeCtor(): NativeBarcodeDetectorCtor | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor })
    .BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
}

async function getNativeDetector(): Promise<DetectorLike | null> {
  if (nativeDetectorPromise) return nativeDetectorPromise;

  nativeDetectorPromise = (async () => {
    const Ctor = getNativeCtor();
    if (!Ctor) return null;
    try {
      let formats: string[] = [...HARDWARE_BARCODE_FORMATS];
      if (typeof Ctor.getSupportedFormats === "function") {
        const supported = await Ctor.getSupportedFormats();
        formats = HARDWARE_BARCODE_FORMATS.filter((f) => supported.includes(f));
      }
      // Require core serial formats (code_128 & qr_code) to trust native path
      if (!formats.includes("code_128") || !formats.includes("qr_code")) {
        return null;
      }
      return new Ctor({ formats });
    } catch {
      return null;
    }
  })();

  return nativeDetectorPromise;
}

export async function getWasmBarcodeDetector(): Promise<DetectorLike> {
  if (wasmDetectorPromise) return wasmDetectorPromise;

  wasmDetectorPromise = (async () => {
    const {
      BarcodeDetector,
      prepareZXingModule,
      ZXING_WASM_VERSION,
    } = await import("barcode-detector/ponyfill");

    prepareZXingModule({
      overrides: {
        locateFile: (filePath: string, prefix: string) => {
          if (filePath.endsWith(".wasm")) {
            return `https://cdn.jsdelivr.net/npm/zxing-wasm@${ZXING_WASM_VERSION}/dist/reader/${filePath}`;
          }
          return prefix + filePath;
        },
      },
    });

    return new BarcodeDetector({
      formats: [...HARDWARE_BARCODE_FORMATS] as BarcodeFormatName[],
    }) as DetectorLike;
  })();

  try {
    return await wasmDetectorPromise;
  } catch (err) {
    wasmDetectorPromise = null;
    throw err;
  }
}

export async function createHybridBarcodeScanner(): Promise<HybridBarcodeScanner> {
  const nativeDetector = await getNativeDetector();
  // Pre-warm WASM only when native isn't available (saves mobile data on Android Chrome)
  const wasmFallback = nativeDetector ? null : await getWasmBarcodeDetector();

  const mapResults = (
    items: DetectedBarcode[],
    source: "native" | "wasm"
  ): DecodedBarcode[] =>
    items
      .map((item) => ({
        value: item.rawValue?.trim() ?? "",
        format: (item.format ?? "barcode").toUpperCase(),
        source: (source === "native" ? "native" : "zxing") as "native" | "zxing",
      }))
      .filter((item) => item.value.length > 0);

  return {
    engine: nativeDetector ? "native" : "wasm",
    async detect(source) {
      if (nativeDetector) {
        try {
          const items = await nativeDetector.detect(source);
          if (items.length > 0) return mapResults(items, "native");
          return [];
        } catch {
          // Fall through to WASM detector on native failure
        }
      }
      const detector = wasmFallback ?? (await getWasmBarcodeDetector());
      const items = await detector.detect(source);
      return mapResults(items, "wasm");
    },
    async detectWithWasm(source) {
      const detector = wasmFallback ?? (await getWasmBarcodeDetector());
      const items = await detector.detect(source);
      return mapResults(items, "wasm");
    },
  };
}

function renderBitmapToCanvas(
  bitmap: ImageBitmap,
  maxSide: number,
  rotationDeg = 0,
  enhanceContrast = false
): HTMLCanvasElement {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const scaledW = Math.max(1, Math.round(bitmap.width * scale));
  const scaledH = Math.max(1, Math.round(bitmap.height * scale));

  const rotated = rotationDeg === 90 || rotationDeg === 270;
  const canvas = document.createElement("canvas");
  canvas.width = rotated ? scaledH : scaledW;
  canvas.height = rotated ? scaledW : scaledH;

  const ctx = canvas.getContext("2d", { willReadFrequently: enhanceContrast });
  if (!ctx) return canvas;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  if (rotationDeg === 90) {
    ctx.translate(canvas.width, 0);
    ctx.rotate(Math.PI / 2);
  } else if (rotationDeg === 270) {
    ctx.translate(0, canvas.height);
    ctx.rotate(-Math.PI / 2);
  }
  ctx.drawImage(bitmap, 0, 0, scaledW, scaledH);
  ctx.restore();

  if (enhanceContrast) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const stretched = Math.min(255, Math.max(0, (gray - 128) * 1.5 + 128));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

export async function decodeBarcodesFromFile(file: File): Promise<DecodedBarcode[]> {
  const results: DecodedBarcode[] = [];
  const seen = new Set<string>();

  const pushUnique = (items: DecodedBarcode[]) => {
    for (const item of items) {
      const key = item.value.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      results.push(item);
    }
  };

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const scanner = await createHybridBarcodeScanner();

    // Pass 1: Hybrid detector (native Android or ZXing-C++ WASM on iPhone)
    try {
      const baseCanvas = renderBitmapToCanvas(bitmap, 2000, 0, false);
      pushUnique(await scanner.detect(baseCanvas));
    } catch {
      // Continue to WASM passes
    }

    // Pass 2: Always run ZXing-C++ WASM if nothing found (and on contrast-boosted image)
    const passes: Array<{ maxSide: number; rotation: number; contrast: boolean }> = [
      { maxSide: 2000, rotation: 0, contrast: false },
      { maxSide: 2000, rotation: 0, contrast: true },
      { maxSide: 1800, rotation: 90, contrast: false },
      { maxSide: 1800, rotation: 270, contrast: false },
    ];

    for (const pass of passes) {
      if (results.length > 0 && pass.contrast) break;
      if (results.length > 0 && pass.rotation !== 0) break;
      // Avoid repeating unrotated non-contrast WASM pass if already used on iOS
      if (scanner.engine === "wasm" && pass.rotation === 0 && !pass.contrast) continue;

      try {
        const canvas = renderBitmapToCanvas(bitmap, pass.maxSide, pass.rotation, pass.contrast);
        pushUnique(await scanner.detectWithWasm(canvas));
      } catch {
        // Continue to next orientation pass
      }
    }
  } finally {
    bitmap?.close();
  }

  return results;
}
