export interface RawCodeInput {
  text: string;
  format: string;
  symbologyIdentifier?: string;
}

export type ExcludedReason =
  | "product_code"
  | "mac_address"
  | "imei"
  | "part_number"
  | "model_number"
  | "url"
  | "invalid_serial";

export interface SerialCandidateItem {
  value: string;
  format: string;
  source: "barcode_label" | "barcode_ocr_match" | "barcode_unlabeled";
  detail: string;
}

export interface ExcludedCodeItem {
  rawValue: string;
  format: string;
  reason: ExcludedReason;
  label: string;
}

export type SerialSelectionOutcome =
  | {
      status: "auto";
      serial: SerialCandidateItem;
      candidates: SerialCandidateItem[];
      excluded: ExcludedCodeItem[];
    }
  | {
      status: "pick";
      reason:
        | "multiple_confirmed"
        | "multiple_ocr_match"
        | "unlabeled_barcodes";
      candidates: SerialCandidateItem[];
      excluded: ExcludedCodeItem[];
    }
  | {
      status: "ocr_fallback";
      reason: "no_valid_barcodes";
      candidates: [];
      excluded: ExcludedCodeItem[];
    };

export const SERIAL_MIN_LENGTH = 5;
export const SERIAL_MAX_LENGTH = 30;
const SERIAL_ALLOWED_REGEX = /^[A-Za-z0-9\-/]+$/;

const PRODUCT_CODE_FORMATS = new Set([
  "EAN13",
  "EAN8",
  "UPCA",
  "UPCE",
  "EANUPC",
  "ISBN",
  "EAN-13",
  "EAN-8",
  "UPC-A",
  "UPC-E",
]);

const MAC_SEPARATED_REGEX =
  /^(?:[0-9A-Fa-f]{2}([:-])[0-9A-Fa-f]{2}(?:\1[0-9A-Fa-f]{2}){4}|[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4}\.[0-9A-Fa-f]{4})$/;

const MAC_LABEL_REGEX = /^(?:mac(?:\s*addr(?:ess)?)?)\s*[:#=\-]?\s*(.+)$/i;
const IMEI_LABEL_REGEX = /^(?:imei\s*\d?|meid)\s*[:#=\-]?\s*(.+)$/i;
const PART_LABEL_REGEX =
  /^(?:p\s*[/\\.]?\s*n\.?|part(?:\s*(?:no|number|#)\.?)?|sku|mpn|ref(?:\s*no\.?)?|art(?:\s*no\.?)?|item\s*(?:no|number|code)\.?|order\s*(?:no|number)\.?)\s*[:#=\-]?\s*(.+)$/i;
const MODEL_LABEL_REGEX =
  /^(?:model(?:\s*(?:no|number|name)\.?)?|m\s*[/\\.]?\s*n\.?|mod\.?)\s*[:#=\-]?\s*(.+)$/i;

const OEM_MODEL_PATTERN =
  /^(?:DS|IPC|NVR|DVR|CP|DH|TL|DIR|DAP|DES|UAP|EAP|ER|RB|KX|LBP|MFC|DCP|BVX|BX|BR|SUA|SRT|UTG)-[A-Z0-9][A-Z0-9\-/]{3,}$/i;

const SERIAL_LABEL_REGEX =
  /\b(?:s\s*[/\\|.]?\s*n\.?|serial(?:\s*(?:no|number|#)\.?)?|sr\.?\s*no\.?|service\s*tag|s\s*[/\\|]\s*t)\s*[:#=\-]?\s*([A-Za-z0-9][A-Za-z0-9\-/]{3,32})/gi;

const SERIAL_LABEL_ONLY_REGEX =
  /^(?:s\s*[/\\|.]?\s*n\.?|serial(?:\s*(?:no|number|#)\.?)?|sr\.?\s*no\.?|service\s*tag|s\s*[/\\|]\s*t)\s*[:#=\-]?$/i;

const SERIAL_STOP_WORDS = new Set([
  "SERIAL",
  "NUMBER",
  "MODEL",
  "CHINA",
  "INDIA",
  "VOLTAGE",
  "POWER",
  "INPUT",
  "OUTPUT",
  "WARRANTY",
  "CAMERA",
  "NETWORK",
  "ROUTER",
  "SWITCH",
  "DEVICE",
  "PRODUCT",
  "SERVICE",
]);

function stripControlChars(raw: string): string {
  // Keep ASCII GS (0x1D) out after GS1 parsing
  return raw.replace(/[\x00-\x1C\x1E\x1F\x7F]/g, "").trim();
}

export function cleanSerialValue(raw: string): string {
  return raw
    .replace(/[\x00-\x1F\x7F]/g, "")
    .trim()
    .replace(/^[:;,."'`(\s]+|[:;,."'`)\s]+$/g, "");
}

export function normalizeSerialKey(raw: string): string {
  return cleanSerialValue(raw).toUpperCase();
}

/**
 * Accepts serials 5–30 chars containing letters, digits, hyphens, and slashes.
 */
export function isValidSerialValue(raw: string): boolean {
  const cleaned = cleanSerialValue(raw);
  if (cleaned.length < SERIAL_MIN_LENGTH || cleaned.length > SERIAL_MAX_LENGTH) {
    return false;
  }
  if (!SERIAL_ALLOWED_REGEX.test(cleaned)) return false;
  if (!/\d/.test(cleaned)) return false;
  if (SERIAL_STOP_WORDS.has(cleaned.toUpperCase())) return false;
  // Reject plain dates like 30/12/2026 or 2026-12-31
  if (/^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(cleaned)) return false;
  return true;
}

export function validateSerialLengthError(raw: string): string | null {
  const cleaned = cleanSerialValue(raw);
  if (!cleaned) return "Enter a serial number.";
  if (cleaned.length < SERIAL_MIN_LENGTH) {
    return `Serial must be at least ${SERIAL_MIN_LENGTH} characters.`;
  }
  if (cleaned.length > SERIAL_MAX_LENGTH) {
    return `Serial must be at most ${SERIAL_MAX_LENGTH} characters.`;
  }
  if (!SERIAL_ALLOWED_REGEX.test(cleaned)) {
    return "Use only letters, numbers, hyphens (-), and slashes (/).";
  }
  return null;
}

function isValidGtinCheckDigit(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  const len = digits.length;
  if (len !== 8 && len !== 12 && len !== 13 && len !== 14) return false;
  let sum = 0;
  for (let i = 0; i < len - 1; i += 1) {
    const d = Number(digits[len - 2 - i]);
    sum += i % 2 === 0 ? d * 3 : d;
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(digits[len - 1]);
}

function isValidLuhn(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = Number(digits[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

function normalizeModelToken(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

function isMacAddress(raw: string): boolean {
  const trimmed = stripControlChars(raw);
  if (MAC_SEPARATED_REGEX.test(trimmed)) return true;
  if (MAC_LABEL_REGEX.test(trimmed)) return true;
  return false;
}

function isImeiValue(raw: string): boolean {
  const trimmed = stripControlChars(raw);
  if (IMEI_LABEL_REGEX.test(trimmed)) return true;
  const digits = trimmed.replace(/[\s\-/]/g, "");
  return /^\d{15}$/.test(digits) && isValidLuhn(digits);
}

/**
 * Extracts GS1 Application Identifier (21) serial number from HRI or raw FNC1 strings.
 * Examples:
 *  - "(01)01234567890128(21)ABC-12345"
 *  - "]d2010123456789012821ABC12345\x1D17271231"
 *  - "21ABC12345" (only when GS1 symbology identifier ]C1 / ]d2 / ]Q3 is present)
 */
export function extractGs1Serial(
  rawText: string,
  symbologyIdentifier = ""
): string | null {
  // HRI parenthesized format: e.g. "(01)01234567890128(21)G12345678(17)271231"
  const hriMatch = /\(21\)\s*([^(\x1D]+)/.exec(rawText);
  if (hriMatch?.[1]) {
    const cleaned = cleanSerialValue(hriMatch[1]);
    if (isValidSerialValue(cleaned)) return cleaned;
  }

  // Raw GS1 stream starting with symbology ID or fixed AI 01 + 14-digit GTIN
  const isGs1Sym = /^](?:C1|d2|Q3|e0)/.test(symbologyIdentifier);
  const body = rawText.replace(/^](?:C1|d2|Q3|e0)/, "");
  if (!isGs1Sym && !/^01\d{14}/.test(body)) {
    return null;
  }

  // Walk common leading fixed-length AIs until AI 21
  let pos = 0;
  let guard = 0;
  while (pos < body.length && guard < 12) {
    guard += 1;
    if (body[pos] === "\x1D") {
      pos += 1;
      continue;
    }
    const ai2 = body.slice(pos, pos + 2);
    if (ai2 === "21") {
      const rest = body.slice(pos + 2);
      const sepIdx = rest.indexOf("\x1D");
      const candidate = sepIdx >= 0 ? rest.slice(0, sepIdx) : rest;
      const cleaned = cleanSerialValue(candidate);
      return isValidSerialValue(cleaned) ? cleaned : null;
    }
    if (ai2 === "01" || ai2 === "02") {
      pos += 16; // AI(2) + GTIN(14)
    } else if (ai2 === "11" || ai2 === "12" || ai2 === "13" || ai2 === "15" || ai2 === "17") {
      pos += 8; // AI(2) + YYMMDD(6)
    } else if (ai2 === "20") {
      pos += 4; // AI(2) + variant(2)
    } else if (ai2 === "10" || ai2 === "22") {
      // Variable-length AI ends at GS (0x1D)
      const nextGs = body.indexOf("\x1D", pos + 2);
      if (nextGs < 0) break;
      pos = nextGs + 1;
    } else {
      break;
    }
  }

  return null;
}

function parseLabeledSerialFromCode(
  rawText: string,
  symbologyIdentifier = ""
): { serials: string[]; excludedReason?: ExcludedReason } {
  const gs1 = extractGs1Serial(rawText, symbologyIdentifier);
  if (gs1) {
    return { serials: [gs1] };
  }

  const trimmed = stripControlChars(rawText.replace(/\x1D/g, " "));
  if (!trimmed) return { serials: [] };

  // JSON QR payloads (e.g. {"SN":"G12345","Model":"DS-2CE..."})
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const serials: string[] = [];
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v !== "string" && typeof v !== "number") continue;
        const key = k.trim().toLowerCase();
        const val = cleanSerialValue(String(v));
        if (/^(?:s\/?n|serial(?:_?no|_?number)?|service_?tag|sr_?no)$/.test(key)) {
          if (isValidSerialValue(val)) serials.push(val);
        }
      }
      if (serials.length > 0) return { serials };
      const keys = Object.keys(obj).map((k) => k.toLowerCase());
      if (keys.some((k) => /(mac|imei|model|part|pn|sku)/.test(k))) {
        return { serials: [], excludedReason: "part_number" };
      }
    } catch {
      // Fall through to plain parsing
    }
  }

  // URLs: only accept explicit serial query parameter
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      for (const param of ["sn", "serial", "serialno", "serial_no", "servicetag", "service_tag"]) {
        const val = url.searchParams.get(param);
        if (val && isValidSerialValue(val)) {
          return { serials: [cleanSerialValue(val)] };
        }
      }
      return { serials: [], excludedReason: "url" };
    } catch {
      return { serials: [], excludedReason: "url" };
    }
  }

  // Check multi-line or single-line explicit serial labels
  const serials: string[] = [];
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (SERIAL_LABEL_ONLY_REGEX.test(line) && i + 1 < lines.length) {
      const nextToken = lines[i + 1].split(/[\s,;]+/)[0] ?? "";
      const cleaned = cleanSerialValue(nextToken);
      if (isValidSerialValue(cleaned)) serials.push(cleaned);
      continue;
    }

    SERIAL_LABEL_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = SERIAL_LABEL_REGEX.exec(line)) !== null) {
      const cleaned = cleanSerialValue(match[1] ?? "");
      if (isValidSerialValue(cleaned)) {
        serials.push(cleaned);
      }
    }
  }

  if (serials.length > 0) {
    return { serials: Array.from(new Set(serials.map(normalizeSerialKey))).map((k) => serials.find((s) => normalizeSerialKey(s) === k)!) };
  }

  // Explicit non-serial labels on single-value barcodes
  if (MAC_LABEL_REGEX.test(trimmed)) return { serials: [], excludedReason: "mac_address" };
  if (IMEI_LABEL_REGEX.test(trimmed)) return { serials: [], excludedReason: "imei" };
  if (PART_LABEL_REGEX.test(trimmed)) return { serials: [], excludedReason: "part_number" };
  if (MODEL_LABEL_REGEX.test(trimmed)) return { serials: [], excludedReason: "model_number" };

  return { serials: [] };
}

function classifySingleCode(
  code: RawCodeInput,
  knownModel?: string | null
): {
  labeledSerials: SerialCandidateItem[];
  unlabeledCandidate: SerialCandidateItem | null;
  excluded: ExcludedCodeItem | null;
} {
  const format = code.format || "Unknown";
  const rawValue = code.text.replace(/\x1D/g, " ").trim();
  const displayRaw = stripControlChars(rawValue);

  if (PRODUCT_CODE_FORMATS.has(format)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "product_code", label: "Product code" },
    };
  }

  const labeled = parseLabeledSerialFromCode(code.text, code.symbologyIdentifier);
  if (labeled.serials.length > 0) {
    return {
      labeledSerials: labeled.serials.map((value) => ({
        value,
        format,
        source: "barcode_label" as const,
        detail: extractGs1Serial(code.text, code.symbologyIdentifier) ? "GS1 (21)" : "Labeled code",
      })),
      unlabeledCandidate: null,
      excluded: null,
    };
  }

  if (labeled.excludedReason) {
    const labelMap: Record<ExcludedReason, string> = {
      product_code: "Product code",
      mac_address: "MAC address",
      imei: "IMEI",
      part_number: "Part number",
      model_number: "Model number",
      url: "Web link",
      invalid_serial: "Invalid format",
    };
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: {
        rawValue: displayRaw,
        format,
        reason: labeled.excludedReason,
        label: labelMap[labeled.excludedReason],
      },
    };
  }

  if (isMacAddress(displayRaw)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "mac_address", label: "MAC address" },
    };
  }

  if (isImeiValue(displayRaw)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "imei", label: "IMEI" },
    };
  }

  // Catch bare EAN/UPC digits decoded inside a Code 128 or ITF wrapper
  if (/^\d{8}$|^\d{12,13}$/.test(displayRaw) && isValidGtinCheckDigit(displayRaw)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "product_code", label: "Product code" },
    };
  }

  const normalizedKnownModel = knownModel ? normalizeModelToken(knownModel) : "";
  if (
    normalizedKnownModel &&
    normalizedKnownModel.length >= 3 &&
    normalizeModelToken(displayRaw) === normalizedKnownModel
  ) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "model_number", label: "Model number" },
    };
  }

  if (OEM_MODEL_PATTERN.test(displayRaw)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "model_number", label: "Model number" },
    };
  }

  const cleaned = cleanSerialValue(displayRaw);
  if (!isValidSerialValue(cleaned)) {
    return {
      labeledSerials: [],
      unlabeledCandidate: null,
      excluded: { rawValue: displayRaw, format, reason: "invalid_serial", label: "Skipped" },
    };
  }

  return {
    labeledSerials: [],
    unlabeledCandidate: {
      value: cleaned,
      format,
      source: "barcode_unlabeled",
      detail: format,
    },
    excluded: null,
  };
}

/**
 * Extracts ONLY serial values printed right next to "S/N", "Serial No",
 * "Serial Number", "Service Tag", or "S/T" (including next-line value).
 */
export function extractOcrLabeledSerials(ocrText: string): string[] {
  const results: string[] = [];
  const seen = new Set<string>();

  const push = (raw: string) => {
    const cleaned = cleanSerialValue(raw);
    if (!isValidSerialValue(cleaned)) return;
    const key = normalizeSerialKey(cleaned);
    if (seen.has(key)) return;
    seen.add(key);
    results.push(cleaned);
  };

  const lines = ocrText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (SERIAL_LABEL_ONLY_REGEX.test(line) && i + 1 < lines.length) {
      const nextToken = lines[i + 1].split(/[\s,;]+/)[0] ?? "";
      push(nextToken);
      continue;
    }

    SERIAL_LABEL_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = SERIAL_LABEL_REGEX.exec(line)) !== null) {
      push(match[1] ?? "");
    }
  }

  return results;
}

function foldLookAlikes(value: string): string {
  return value
    .toUpperCase()
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1")
    .replace(/S/g, "5")
    .replace(/B/g, "8")
    .replace(/Z/g, "2");
}

function deduplicateCandidates(items: SerialCandidateItem[]): SerialCandidateItem[] {
  const seen = new Set<string>();
  const unique: SerialCandidateItem[] = [];
  for (const item of items) {
    const key = normalizeSerialKey(item.value);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(item);
  }
  return unique;
}

/**
 * Selects serial candidates strictly following:
 *  a) Explicit serial label inside code data (S/N, Serial No, Service Tag, GS1 AI 21)
 *  b) Otherwise, OCR text next to those labels matched against decoded non-excluded barcodes
 * Returns status="auto" ONLY when exactly ONE candidate is confirmed.
 * Never guesses on unlabeled barcodes.
 */
export function selectSerialFromScan(
  codes: RawCodeInput[],
  options?: {
    ocrText?: string | null;
    knownModel?: string | null;
  }
): SerialSelectionOutcome {
  const labeledSerials: SerialCandidateItem[] = [];
  const unlabeledBarcodes: SerialCandidateItem[] = [];
  const excluded: ExcludedCodeItem[] = [];

  for (const code of codes) {
    const classified = classifySingleCode(code, options?.knownModel);
    if (classified.labeledSerials.length > 0) {
      labeledSerials.push(...classified.labeledSerials);
    } else if (classified.unlabeledCandidate) {
      unlabeledBarcodes.push(classified.unlabeledCandidate);
    } else if (classified.excluded) {
      excluded.push(classified.excluded);
    }
  }

  const uniqueLabeled = deduplicateCandidates(labeledSerials);
  const uniqueUnlabeled = deduplicateCandidates(unlabeledBarcodes);

  // Rule 3a: label inside decoded barcode / QR / DataMatrix / GS1 AI 21
  if (uniqueLabeled.length === 1) {
    return {
      status: "auto",
      serial: uniqueLabeled[0],
      candidates: uniqueLabeled,
      excluded,
    };
  }
  if (uniqueLabeled.length > 1) {
    return {
      status: "pick",
      reason: "multiple_confirmed",
      candidates: uniqueLabeled,
      excluded,
    };
  }

  // No valid non-excluded barcode candidates -> OCR fallback
  if (uniqueUnlabeled.length === 0) {
    return {
      status: "ocr_fallback",
      reason: "no_valid_barcodes",
      candidates: [],
      excluded,
    };
  }

  // Rule 3b: OCR next to S/N / Serial No / Service Tag matched against decoded barcodes
  const ocrText = options?.ocrText?.trim() ?? "";
  if (ocrText) {
    const ocrLabeled = extractOcrLabeledSerials(ocrText);
    if (ocrLabeled.length > 0) {
      const exactMatches = uniqueUnlabeled.filter((bc) =>
        ocrLabeled.some((ocr) => normalizeSerialKey(ocr) === normalizeSerialKey(bc.value))
      );
      const foldMatches = uniqueUnlabeled.filter((bc) =>
        ocrLabeled.some((ocr) => foldLookAlikes(ocr) === foldLookAlikes(bc.value))
      );

      // If multiple barcodes are look-alikes matching the OCR text (e.g. 0/O or 5/S), never guess
      const matched =
        foldMatches.length > 1
          ? foldMatches
          : exactMatches.length > 0
          ? exactMatches
          : foldMatches;

      const uniqueMatched = deduplicateCandidates(matched).map((bc) => ({
        ...bc,
        source: "barcode_ocr_match" as const,
        detail: "Matched S/N label",
      }));

      if (uniqueMatched.length === 1) {
        return {
          status: "auto",
          serial: uniqueMatched[0],
          candidates: uniqueMatched,
          excluded,
        };
      }
      if (uniqueMatched.length > 1) {
        return {
          status: "pick",
          reason: "multiple_ocr_match",
          candidates: uniqueMatched,
          excluded,
        };
      }
    }
  }

  // Never guess on unlabeled barcodes — always let the user tap the right one
  return {
    status: "pick",
    reason: "unlabeled_barcodes",
    candidates: uniqueUnlabeled,
    excluded,
  };
}

/**
 * Splits newline/comma-separated saved serial blobs into a normalized Set for duplicate checks.
 */
export function buildSavedSerialSet(
  values: Iterable<string | null | undefined>
): Set<string> {
  const set = new Set<string>();
  for (const blob of values) {
    if (!blob) continue;
    for (const part of blob.split(/[\r\n,;]+/)) {
      const key = normalizeSerialKey(part);
      if (key) set.add(key);
    }
  }
  return set;
}

export function isDuplicateSerial(
  candidate: string,
  savedSet: ReadonlySet<string>
): boolean {
  const key = normalizeSerialKey(candidate);
  return key.length > 0 && savedSet.has(key);
}

export interface FilteredOcrCandidates {
  labeled: string[];
  unlabeled: string[];
}

/**
 * Extracts and strictly filters OCR text candidates when no barcode matched.
 * Excludes MAC addresses, IMEIs, GTIN/EAN/UPC digits, part/model numbers,
 * knownModel, P/N or Model lines, and invalid lengths/characters.
 */
export function filterOcrSerialCandidates(
  ocrText: string,
  options?: { knownModel?: string | null }
): FilteredOcrCandidates {
  const normalizedKnownModel = options?.knownModel
    ? normalizeModelToken(options.knownModel)
    : "";

  const isExcludedToken = (token: string): boolean => {
    const cleaned = cleanSerialValue(token);
    if (!isValidSerialValue(cleaned)) return true;
    if (isMacAddress(cleaned)) return true;
    if (isImeiValue(cleaned)) return true;
    if (/^\d{8}$|^\d{12,14}$/.test(cleaned) && isValidGtinCheckDigit(cleaned)) {
      return true;
    }
    if (
      normalizedKnownModel &&
      normalizedKnownModel.length >= 3 &&
      normalizeModelToken(cleaned) === normalizedKnownModel
    ) {
      return true;
    }
    if (OEM_MODEL_PATTERN.test(cleaned)) return true;
    return false;
  };

  const labeled: string[] = [];
  const seen = new Set<string>();

  for (const raw of extractOcrLabeledSerials(ocrText)) {
    const cleaned = cleanSerialValue(raw);
    if (isExcludedToken(cleaned)) continue;
    const key = normalizeSerialKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    labeled.push(cleaned);
  }

  const unlabeledRaw: string[] = [];
  const lines = ocrText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    // Skip lines clearly describing non-serial fields
    if (
      MAC_LABEL_REGEX.test(line) ||
      IMEI_LABEL_REGEX.test(line) ||
      PART_LABEL_REGEX.test(line) ||
      MODEL_LABEL_REGEX.test(line) ||
      /(?:phone|tel|mob|email|www\.|https?:|gstin|date|total|amount|rs\.?|inr|₹|made\s+in)/i.test(
        line
      )
    ) {
      continue;
    }

    for (const token of line.split(/[\s,;()]+/)) {
      const cleaned = cleanSerialValue(token);
      if (isExcludedToken(cleaned)) continue;
      const key = normalizeSerialKey(cleaned);
      if (seen.has(key)) continue;
      seen.add(key);
      unlabeledRaw.push(cleaned);
    }
  }

  // Prefer mixed alphanumeric codes over pure numbers, then longer serials
  unlabeledRaw.sort((a, b) => {
    const aMixed = /[A-Za-z]/.test(a) && /\d/.test(a) ? 1 : 0;
    const bMixed = /[A-Za-z]/.test(b) && /\d/.test(b) ? 1 : 0;
    if (aMixed !== bMixed) return bMixed - aMixed;
    return b.length - a.length;
  });

  return {
    labeled: labeled.slice(0, 6),
    unlabeled: unlabeledRaw.slice(0, 6),
  };
}
