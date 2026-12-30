"use client";

export type PaddleModelTier = "tiny" | "small";

export interface PaddleOcrOutput {
  text: string;
  lines: Array<{ text: string; score: number }>;
  averageScore: number;
  durationMs: number;
  modelTier: PaddleModelTier;
}

type PaddleInstance = Awaited<
  ReturnType<(typeof import("@paddleocr/paddleocr-js"))["PaddleOCR"]["create"]>
>;

const ORT_WASM_CDN = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/";

const MODEL_CONFIGS: Record<
  PaddleModelTier,
  { det: string; rec: string; maxSide: number; label: string }
> = {
  tiny: {
    det: "PP-OCRv6_tiny_det",
    rec: "PP-OCRv6_tiny_rec",
    maxSide: 1600,
    label: "PP-OCRv6 Tiny (Fast, ~6 MB)",
  },
  small: {
    det: "PP-OCRv6_small_det",
    rec: "PP-OCRv6_small_rec",
    maxSide: 2000,
    label: "PP-OCRv6 Small (High Accuracy, ~31 MB)",
  },
};

const instanceCache = new Map<PaddleModelTier, Promise<PaddleInstance>>();

async function getPaddleInstance(
  tier: PaddleModelTier,
  onStatus?: (message: string) => void
): Promise<PaddleInstance> {
  const existing = instanceCache.get(tier);
  if (existing) {
    return existing;
  }

  const config = MODEL_CONFIGS[tier];
  onStatus?.(`Loading ${config.label} (first time only)...`);

  const loader = (async () => {
    const { PaddleOCR } = await import("@paddleocr/paddleocr-js");
    const ocr = await PaddleOCR.create({
      textDetectionModelName: config.det,
      textRecognitionModelName: config.rec,
      worker: false,
      ortOptions: {
        backend: "auto",
        wasmPaths: ORT_WASM_CDN,
      },
    });
    return ocr;
  })();

  instanceCache.set(tier, loader);

  try {
    return await loader;
  } catch (err) {
    // Allow retrying later if first download failed due to weak mobile network
    instanceCache.delete(tier);
    throw err;
  }
}

async function prepareImageCanvas(
  file: File,
  maxSide: number
): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Could not prepare image canvas for OCR.");
    }
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

export function getPaddleModelLabel(tier: PaddleModelTier): string {
  return MODEL_CONFIGS[tier].label;
}

export async function runPaddleOcr(
  file: File,
  tier: PaddleModelTier = "tiny",
  onStatus?: (message: string) => void
): Promise<PaddleOcrOutput> {
  const config = MODEL_CONFIGS[tier];
  const ocr = await getPaddleInstance(tier, onStatus);

  onStatus?.("Optimizing photo for sharp text reading...");
  const canvas = await prepareImageCanvas(file, config.maxSide);

  onStatus?.("Reading text with PaddleOCR...");
  const started = performance.now();
  const results = await ocr.predict(canvas);
  const durationMs = Math.round(performance.now() - started);

  const first = results[0];
  const items = first?.items ?? [];

  // Sort detected boxes in natural top-to-bottom, left-to-right reading order
  const sorted = [...items].sort((a, b) => {
    const ay = a.poly?.[0]?.[1] ?? 0;
    const by = b.poly?.[0]?.[1] ?? 0;
    if (Math.abs(ay - by) > 16) return ay - by;
    const ax = a.poly?.[0]?.[0] ?? 0;
    const bx = b.poly?.[0]?.[0] ?? 0;
    return ax - bx;
  });

  const lines = sorted
    .map((item) => ({
      text: (item.text ?? "").trim(),
      score: typeof item.score === "number" ? item.score : 0,
    }))
    .filter((line) => line.text.length > 0);

  const averageScore =
    lines.length > 0
      ? lines.reduce((sum, line) => sum + line.score, 0) / lines.length
      : 0;

  return {
    text: lines.map((line) => line.text).join("\n"),
    lines,
    averageScore,
    durationMs,
    modelTier: tier,
  };
}
