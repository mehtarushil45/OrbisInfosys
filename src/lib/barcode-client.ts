"use client";

import type { DecodedBarcode } from "./ocr-parser";

const NATIVE_FORMATS = [
  "code_128",
  "code_39",
  "code_93",
  "ean_13",
  "ean_8",
  "upc_a",
  "upc_e",
  "qr_code",
  "data_matrix",
  "pdf417",
  "itf",
];

interface NativeBarcodeDetection {
  rawValue?: string;
  format?: string;
}

interface NativeBarcodeDetectorInstance {
  detect(source: ImageBitmap | HTMLCanvasElement): Promise<NativeBarcodeDetection[]>;
}

interface NativeBarcodeDetectorCtor {
  new (options?: { formats?: string[] }): NativeBarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

function getNativeBarcodeDetector(): NativeBarcodeDetectorCtor | null {
  if (typeof window === "undefined") return null;
  const candidate = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor })
    .BarcodeDetector;
  return typeof candidate === "function" ? candidate : null;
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
  } else if (rotationDeg === 180) {
    ctx.translate(canvas.width, canvas.height);
    ctx.rotate(Math.PI);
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
      // Boost contrast for faint gray thermal / box barcodes
      const stretched = Math.min(255, Math.max(0, (gray - 128) * 1.45 + 128));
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

  const pushUnique = (value: string | undefined, format: string, source: "native" | "zxing") => {
    const cleaned = value?.trim();
    if (!cleaned) return;
    const key = cleaned.toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push({ value: cleaned, format, source });
  };

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);

    // Pass 1: Native BarcodeDetector (hardware-accelerated on Android Chrome)
    const DetectorCtor = getNativeBarcodeDetector();
    if (DetectorCtor) {
      try {
        let formats = NATIVE_FORMATS;
        if (typeof DetectorCtor.getSupportedFormats === "function") {
          const supported = await DetectorCtor.getSupportedFormats();
          formats = NATIVE_FORMATS.filter((f) => supported.includes(f));
        }
        if (formats.length > 0) {
          const detector = new DetectorCtor({ formats });
          const nativeCanvas = renderBitmapToCanvas(bitmap, 2000, 0, false);
          const detected = await detector.detect(nativeCanvas);
          for (const item of detected) {
            pushUnique(item.rawValue, item.format ?? "barcode", "native");
          }
        }
      } catch {
        // Gracefully continue to ZXing fallback
      }
    }

    // Pass 2: @zxing/browser multi-orientation & contrast-enhanced pass
    const { BrowserMultiFormatReader } = await import("@zxing/browser");
    const reader = new BrowserMultiFormatReader();

    const passes: Array<{ maxSide: number; rotation: number; contrast: boolean }> = [
      { maxSide: 1800, rotation: 0, contrast: false },
      { maxSide: 1800, rotation: 0, contrast: true },
      { maxSide: 1600, rotation: 90, contrast: false },
      { maxSide: 1600, rotation: 270, contrast: false },
    ];

    for (const pass of passes) {
      // Stop running extra rotated passes once a barcode is already decoded cleanly
      if (results.length > 0 && pass.rotation !== 0) break;
      if (results.length > 0 && pass.contrast) break;

      try {
        const canvas = renderBitmapToCanvas(bitmap, pass.maxSide, pass.rotation, pass.contrast);
        const decoded = reader.decodeFromCanvas(canvas);
        if (decoded) {
          pushUnique(decoded.getText(), String(decoded.getBarcodeFormat()), "zxing");
        }
      } catch {
        // NotFoundException is normal when no barcode is present in this pass
      }
    }
  } finally {
    bitmap?.close();
  }

  return results;
}
