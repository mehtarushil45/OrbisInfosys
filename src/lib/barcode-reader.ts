"use client";

import type { ReadInputBarcodeFormat, ReadResult } from "zxing-wasm/reader";

export const SCAN_BARCODE_FORMATS: ReadInputBarcodeFormat[] = [
  "Code128",
  "Code39",
  "Code93",
  "ITF",
  "DataMatrix",
  "QRCode",
  "EAN13",
  "EAN8",
  "UPCA",
  "UPCE",
];

export interface DecodedBarcodeItem {
  text: string;
  format: string;
  symbologyIdentifier: string;
  position: {
    topLeft: { x: number; y: number };
    topRight: { x: number; y: number };
    bottomRight: { x: number; y: number };
    bottomLeft: { x: number; y: number };
  };
}

let zxingPromise: Promise<typeof import("zxing-wasm/reader")> | null = null;

async function getReaderModule() {
  if (!zxingPromise) {
    zxingPromise = (async () => {
      const mod = await import("zxing-wasm/reader");
      await mod.prepareZXingModule({
        overrides: {
          locateFile: (path: string, prefix: string) => {
            if (path.endsWith(".wasm")) {
              return "/wasm/zxing_reader.wasm";
            }
            return prefix + path;
          },
        },
        fireImmediately: true,
      });
      return mod;
    })().catch((err) => {
      zxingPromise = null;
      throw err;
    });
  }
  return zxingPromise;
}

/**
 * Starts loading the self-hosted zxing_reader.wasm binary immediately
 * while the camera initializes. Runs strictly in memory on the device.
 */
export function prewarmBarcodeReader(): Promise<void> {
  return getReaderModule().then(() => undefined);
}

function mapResults(results: ReadResult[]): DecodedBarcodeItem[] {
  const items: DecodedBarcodeItem[] = [];
  for (const r of results) {
    if (!r.isValid) continue;
    const text = (r.text ?? "").trim();
    if (!text) continue;
    items.push({
      text,
      format: r.format,
      symbologyIdentifier: r.symbologyIdentifier ?? "",
      position: r.position,
    });
  }
  return items;
}

const READER_OPTIONS = {
  formats: SCAN_BARCODE_FORMATS,
  maxNumberOfSymbols: 24,
  tryHarder: true,
  tryRotate: true,
  tryInvert: true,
  tryDownscale: true,
  textMode: "HRI" as const,
};

/**
 * Decodes all supported barcodes (plus EAN/UPC for exclusion) directly
 * from an in-memory canvas without JPEG re-encoding.
 */
export async function readAllBarcodesFromCanvas(
  canvas: HTMLCanvasElement
): Promise<DecodedBarcodeItem[]> {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || canvas.width <= 0 || canvas.height <= 0) return [];
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const { readBarcodes } = await getReaderModule();
  const results = await readBarcodes(imageData, READER_OPTIONS);
  return mapResults(results);
}

/**
 * Decodes all supported barcodes from an uploaded/captured image File or Blob.
 */
export async function readAllBarcodesFromFile(
  file: Blob
): Promise<DecodedBarcodeItem[]> {
  const { readBarcodes } = await getReaderModule();
  const results = await readBarcodes(file, READER_OPTIONS);
  return mapResults(results);
}
