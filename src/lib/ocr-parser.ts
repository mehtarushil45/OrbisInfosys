import type { Category } from "./types";
import { parseLocalDate } from "./format";

export interface DecodedBarcode {
  value: string;
  format: string;
  source: "native" | "zxing";
}

export interface OcrExtractedFields {
  rawText: string;
  barcodes: DecodedBarcode[];
  title: string | null;
  brand: string | null;
  model: string | null;
  serialNumbers: string | null;
  quantity: number | null;
  installedDate: string | null;
  warrantyExpiry: string | null;
  invoiceNumber: string | null;
  amountInr: string | null;
  gstin: string | null;
  suggestedCategoryId: string | null;
  suggestedCategoryName: string | null;
  detectedFieldCount: number;
}

const KNOWN_BRANDS: ReadonlyArray<{ label: string; aliases: string[] }> = [
  // CCTV & Security
  { label: "Hikvision", aliases: ["hikvision", "hik vision"] },
  { label: "CP Plus", aliases: ["cp plus", "cpplus", "cp-plus"] },
  { label: "Dahua", aliases: ["dahua"] },
  { label: "Prama", aliases: ["prama"] },
  { label: "Uniview", aliases: ["uniview", "unv"] },
  { label: "Ezviz", aliases: ["ezviz"] },
  { label: "Imou", aliases: ["imou"] },
  { label: "Secureye", aliases: ["secureye"] },
  { label: "Honeywell", aliases: ["honeywell"] },
  { label: "Bosch", aliases: ["bosch"] },
  { label: "Matrix", aliases: ["matrix comsec"] },
  { label: "eSSL", aliases: ["essl"] },
  { label: "ZKTeco", aliases: ["zkteco"] },
  // Networking
  { label: "TP-Link", aliases: ["tp-link", "tplink", "tp link"] },
  { label: "D-Link", aliases: ["d-link", "dlink", "d link"] },
  { label: "Cisco", aliases: ["cisco"] },
  { label: "Ubiquiti", aliases: ["ubiquiti", "unifi"] },
  { label: "Netgear", aliases: ["netgear"] },
  { label: "MikroTik", aliases: ["mikrotik"] },
  { label: "Tenda", aliases: ["tenda"] },
  { label: "Aruba", aliases: ["aruba"] },
  { label: "Syrotech", aliases: ["syrotech"] },
  { label: "Digisol", aliases: ["digisol"] },
  { label: "Mercusys", aliases: ["mercusys"] },
  { label: "Grandstream", aliases: ["grandstream"] },
  { label: "Netlink", aliases: ["netlink"] },
  // Computers & Storage
  { label: "Dell", aliases: ["dell"] },
  { label: "HP", aliases: ["hewlett-packard", "hewlett packard", "hp inc", "hp"] },
  { label: "Lenovo", aliases: ["lenovo", "thinkpad", "ideapad"] },
  { label: "Acer", aliases: ["acer"] },
  { label: "Asus", aliases: ["asus"] },
  { label: "Apple", aliases: ["apple", "macbook"] },
  { label: "Intel", aliases: ["intel"] },
  { label: "AMD", aliases: ["amd", "ryzen"] },
  { label: "Kingston", aliases: ["kingston"] },
  { label: "Crucial", aliases: ["crucial"] },
  { label: "Western Digital", aliases: ["western digital", "wd purple", "wd blue", "wd red"] },
  { label: "Seagate", aliases: ["seagate", "skyhawk", "barracuda"] },
  { label: "Samsung", aliases: ["samsung"] },
  { label: "Gigabyte", aliases: ["gigabyte"] },
  { label: "MSI", aliases: ["msi"] },
  { label: "Zebronics", aliases: ["zebronics"] },
  { label: "LG", aliases: ["lg electronics"] },
  { label: "BenQ", aliases: ["benq"] },
  // Printers & Scanners
  { label: "Epson", aliases: ["epson"] },
  { label: "Canon", aliases: ["canon"] },
  { label: "Brother", aliases: ["brother"] },
  { label: "Ricoh", aliases: ["ricoh"] },
  { label: "Kyocera", aliases: ["kyocera"] },
  { label: "Pantum", aliases: ["pantum"] },
  { label: "Zebra", aliases: ["zebra"] },
  // UPS & Power
  { label: "APC", aliases: ["apc by schneider", "apc"] },
  { label: "Microtek", aliases: ["microtek"] },
  { label: "Luminous", aliases: ["luminous"] },
  { label: "Numeric", aliases: ["numeric"] },
  { label: "V-Guard", aliases: ["v-guard", "vguard"] },
  { label: "Eaton", aliases: ["eaton"] },
  { label: "Vertiv", aliases: ["vertiv"] },
  { label: "Exide", aliases: ["exide"] },
  { label: "Amaron", aliases: ["amaron"] },
];

const CATEGORY_KEYWORDS: ReadonlyArray<{ categoryMatch: string[]; keywords: string[] }> = [
  {
    categoryMatch: ["cctv", "security", "surveillance"],
    keywords: [
      "cctv",
      "dvr",
      "nvr",
      "camera",
      "dome",
      "bullet",
      "ptz",
      "ip cam",
      "hikvision",
      "cp plus",
      "cpplus",
      "dahua",
      "prama",
      "uniview",
      "ezviz",
      "imou",
      "biometric",
      "essl",
      "zkteco",
      "smps",
      "turret",
      "irpf",
    ],
  },
  {
    categoryMatch: ["network"],
    keywords: [
      "router",
      "switch",
      "access point",
      "wifi",
      "wi-fi",
      "wireless",
      "modem",
      "poe",
      "sfp",
      "tp-link",
      "d-link",
      "ubiquiti",
      "unifi",
      "mikrotik",
      "netgear",
      "cisco",
      "aruba",
      "syrotech",
      "digisol",
      "patch panel",
      "ont",
      "olt",
      "gpon",
      "lan",
    ],
  },
  {
    categoryMatch: ["printer", "scanner"],
    keywords: [
      "printer",
      "scanner",
      "toner",
      "cartridge",
      "laserjet",
      "inkjet",
      "ecotank",
      "epson",
      "canon",
      "brother",
      "ricoh",
      "kyocera",
      "pantum",
    ],
  },
  {
    categoryMatch: ["ups", "power"],
    keywords: [
      "ups",
      "inverter",
      "battery",
      "stabilizer",
      "apc",
      "microtek",
      "luminous",
      "numeric",
      "v-guard",
      "eaton",
      "vertiv",
      "exide",
      "amaron",
    ],
  },
  {
    categoryMatch: ["software", "license"],
    keywords: [
      "antivirus",
      "windows",
      "microsoft 365",
      "office 365",
      "license",
      "licence",
      "quick heal",
      "kaspersky",
      "tally",
      "subscription",
    ],
  },
  {
    categoryMatch: ["cabling", "cable", "accessor"],
    keywords: [
      "cat6",
      "cat5",
      "bnc",
      "rj45",
      "patch cord",
      "fiber cable",
      "pvc pipe",
      "casing",
      "adapter",
      "connector",
      "extender",
      "hdmi cable",
    ],
  },
  {
    categoryMatch: ["computer", "laptop", "pc"],
    keywords: [
      "laptop",
      "desktop",
      "monitor",
      "keyboard",
      "mouse",
      "ssd",
      "hdd",
      "hard disk",
      "ram",
      "motherboard",
      "processor",
      "thinkpad",
      "ideapad",
      "latitude",
      "inspiron",
      "optiplex",
      "pavilion",
      "macbook",
      "dell",
      "lenovo",
      "asus",
      "acer",
    ],
  },
];

const SERIAL_STOP_WORDS = new Set([
  "SERIAL",
  "NUMBER",
  "MODEL",
  "MADEIN",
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
  "INVOICE",
  "ADDRESS",
  "PHONE",
  "EMAIL",
  "TOTAL",
  "AMOUNT",
  "DATE",
  "QTY",
  "PRICE",
  "HTTPS",
  "COM",
  "WWW",
]);

const MONTH_MAP: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  sept: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

const GSTIN_REGEX = /\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z])\b/;

function cleanToken(raw: string): string {
  return raw.trim().replace(/^[:;,#.\-–—\s]+|[:;,#.\-–—\s]+$/g, "");
}

function isLikelySerial(candidate: string): boolean {
  const cleaned = cleanToken(candidate);
  if (cleaned.length < 5 || cleaned.length > 42) return false;
  if (/\s/.test(cleaned)) return false;
  const upper = cleaned.toUpperCase();
  if (SERIAL_STOP_WORDS.has(upper)) return false;
  // Must contain at least one digit (avoids ordinary words)
  if (!/\d/.test(cleaned)) return false;
  // Must be alphanumeric plus allowed separators
  if (!/^[A-Za-z0-9:/\-_.]+$/.test(cleaned)) return false;
  // Avoid plain dates like 30/12/2026 or 2026-12-30
  if (/^\d{1,4}[/-]\d{1,2}[/-]\d{1,4}$/.test(cleaned)) return false;
  // Avoid price values like 18500.00
  if (/^\d+\.\d{2}$/.test(cleaned)) return false;
  return true;
}

function parseBarcodePayload(value: string): {
  serials: string[];
  model: string | null;
} {
  const trimmed = value.trim();
  if (!trimmed) return { serials: [], model: null };

  // JSON QR payloads (some OEM boxes encode {"SN":"...","Model":"..."})
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
    try {
      const obj = JSON.parse(trimmed) as Record<string, unknown>;
      const serials: string[] = [];
      let model: string | null = null;
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v !== "string" && typeof v !== "number") continue;
        const key = k.toLowerCase();
        const strVal = String(v).trim();
        if (/(sn|serial|tag|imei|did|uid)/.test(key) && strVal.length >= 4) {
          serials.push(strVal);
        } else if (/model/.test(key) && strVal.length >= 2) {
          model = strVal;
        }
      }
      if (serials.length > 0 || model) return { serials, model };
    } catch {
      // Fall through to plain parsing
    }
  }

  // Multi-line QR labels (common on Hikvision / CP Plus / Dahua boxes)
  if (trimmed.includes("\n") || trimmed.includes("\r")) {
    const lines = trimmed
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const serials: string[] = [];
    let model: string | null = null;
    for (const line of lines) {
      const snMatch = /(?:s\/?n|serial(?:\s*no\.?)?|service\s*tag|imei)\s*[:#]?\s*([A-Za-z0-9\-_:]{5,40})/i.exec(
        line
      );
      if (snMatch?.[1] && isLikelySerial(snMatch[1])) {
        serials.push(cleanToken(snMatch[1]));
        continue;
      }
      const modelMatch = /(?:model(?:\s*no\.?)?|p\/?n)\s*[:#]?\s*([A-Za-z0-9\-_./]{3,40})/i.exec(
        line
      );
      if (modelMatch?.[1]) {
        model = cleanToken(modelMatch[1]);
        continue;
      }
      if (isLikelySerial(line)) {
        serials.push(cleanToken(line));
      }
    }
    if (serials.length > 0 || model) return { serials, model };
  }

  // Ignore pure http URLs without useful serial query param
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      for (const key of ["sn", "serial", "s", "id", "did"]) {
        const val = url.searchParams.get(key);
        if (val && isLikelySerial(val)) {
          return { serials: [val], model: null };
        }
      }
      return { serials: [], model: null };
    } catch {
      return { serials: [], model: null };
    }
  }

  // Strip prefix like "S/N:ABC12345" or "SN ABC12345"
  const prefixed = /^(?:s\/?n|serial(?:\s*no\.?)?)\s*[:#\-]?\s*([A-Za-z0-9\-_:]{5,40})$/i.exec(
    trimmed
  );
  if (prefixed?.[1]) {
    return { serials: [cleanToken(prefixed[1])], model: null };
  }

  // Raw barcode value (Code-128 / Code-39 / EAN / UPC / QR serial)
  if (trimmed.length >= 4 && trimmed.length <= 64 && !/\s{2,}/.test(trimmed)) {
    return { serials: [trimmed], model: null };
  }

  return { serials: [], model: null };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function detectBrand(text: string): string | null {
  const lower = text.toLowerCase();
  for (const brand of KNOWN_BRANDS) {
    for (const alias of brand.aliases) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(alias)}(?:$|[^a-z0-9])`, "i");
      if (pattern.test(lower)) {
        return brand.label;
      }
    }
  }
  return null;
}

function detectModel(text: string, barcodeModel: string | null): string | null {
  if (barcodeModel) return barcodeModel;

  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const match = /\b(?:model(?:\s*(?:no|number|name)\.?)?|part\s*(?:no|number)\.?|p\/n|sku)\s*[:#\-]?\s*([A-Za-z0-9][A-Za-z0-9\-_./()]{2,36})/i.exec(
      line
    );
    if (match?.[1]) {
      const cleaned = cleanToken(match[1]);
      if (
        cleaned.length >= 3 &&
        !/^(no|number|name|code)$/i.test(cleaned) &&
        /\d/.test(cleaned)
      ) {
        return cleaned;
      }
    }
  }

  // Common CCTV & networking model prefixes
  const patternMatch = /\b((?:DS|IPC|NVR|DVR|CP|DH|TL|DIR|DAP|DES|UAP|EAP|ER|RB|KX|LBP|MFC|DCP|BVX|BX|BR|SUA|SRT|UTG|ES|HIK)-[A-Za-z0-9][A-Za-z0-9\-_/]{2,28})\b/.exec(
    text
  );
  if (patternMatch?.[1]) {
    return cleanToken(patternMatch[1]);
  }

  return null;
}

export interface SerialCandidate {
  value: string;
  labeled: boolean;
}

const SPEC_TOKEN_REGEX =
  /^(?:\d+(?:\.\d+)?(?:v|a|w|hz|khz|mhz|ghz|mbps|gbps|mp|mm|cm|db|dbi|k|mah|va|kva|gb|tb|mb)|(?:1080|720|480|2160)p|ip\d{2}|802\.11[a-z/]*|cat[5678][ea]?|rj45|usb\d?|hdmi\d?|dc\d+v|ac\d+v|poe\+?|h\.?26[45]\+?)$/i;

const SERIAL_LABEL_ONLY_REGEX =
  /^(?:s\s*[/\\|.]?\s*n\.?|serial(?:\s*(?:no|number|#)\.?)?|sr\.?\s*no\.?|service\s*tag|s\s*[/\\|]\s*t|imei\s*1?|device\s*id|did|mac(?:\s*addr(?:ess)?)?)\s*[:#=\-]?$/i;

const SERIAL_LINE_REGEX =
  /\b(?:s\s*[/\\|.]?\s*n\.?|serial(?:\s*(?:no|number|#)\.?)?|sr\.?\s*no\.?|service\s*tag|s\s*[/\\|]\s*t|imei\s*1?|device\s*id|did)\s*[:#=\-]?\s*([A-Za-z0-9][A-Za-z0-9\-_:.]{3,38})/gi;

const MAC_LINE_REGEX =
  /\b(?:MAC(?:\s*Addr(?:ess)?)?)\s*[:#=\-]?\s*([0-9A-Fa-f]{2}(?:[:-][0-9A-Fa-f]{2}){5})\b/gi;

function isUsefulUnlabeledSerial(token: string): boolean {
  const cleaned = cleanToken(token);
  if (cleaned.length < 5 || cleaned.length > 36) return false;
  if (!isLikelySerial(cleaned)) return false;
  if (SPEC_TOKEN_REGEX.test(cleaned)) return false;
  // Exclude common Indian GST/invoice prefixes if they appear standalone? Keep alphanumeric codes!
  return true;
}

export function extractSerialCandidatesFromOcr(rawText: string): SerialCandidate[] {
  const candidates: SerialCandidate[] = [];
  const seen = new Set<string>();

  const pushCandidate = (rawValue: string, labeled: boolean) => {
    const cleaned = cleanToken(rawValue);
    if (!cleaned) return;
    const isMac = /^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(cleaned);
    if (!isMac && !isLikelySerial(cleaned)) return;
    if (!isMac && SPEC_TOKEN_REGEX.test(cleaned)) return;

    const key = cleaned.toUpperCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ value: cleaned, labeled });
  };

  const lines = rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  // Pass 1: Explicitly labeled serial numbers (including split-line "S/N:" + next line value)
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];

    if (SERIAL_LABEL_ONLY_REGEX.test(line) && i + 1 < lines.length) {
      const nextToken = lines[i + 1].split(/\s+/)[0] ?? "";
      pushCandidate(nextToken, true);
      continue;
    }

    SERIAL_LINE_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = SERIAL_LINE_REGEX.exec(line)) !== null) {
      if (match[1]) pushCandidate(match[1], true);
    }

    MAC_LINE_REGEX.lastIndex = 0;
    while ((match = MAC_LINE_REGEX.exec(line)) !== null) {
      if (match[1]) pushCandidate(match[1], true);
    }
  }

  // Pass 2: Unlabeled serial-like tokens (e.g., user cropped straight onto the printed code)
  const unlabeledTokens: string[] = [];
  for (const line of lines) {
    if (/(phone|tel|mob|email|www\.|https?:|gstin|date|total|amount|rs\.?|inr|₹)/i.test(line)) {
      continue;
    }
    const tokens = line.split(/[\s,;()]+/);
    for (const token of tokens) {
      const cleaned = cleanToken(token);
      if (isUsefulUnlabeledSerial(cleaned)) {
        unlabeledTokens.push(cleaned);
      }
    }
  }

  // Rank mixed letter+digit codes above pure numeric codes
  unlabeledTokens.sort((a, b) => {
    const aMixed = /[A-Za-z]/.test(a) && /\d/.test(a) ? 1 : 0;
    const bMixed = /[A-Za-z]/.test(b) && /\d/.test(b) ? 1 : 0;
    if (aMixed !== bMixed) return bMixed - aMixed;
    return b.length - a.length;
  });

  for (const token of unlabeledTokens) {
    pushCandidate(token, false);
  }

  return candidates.slice(0, 10);
}

function detectSerialsFromText(text: string): string[] {
  return extractSerialCandidatesFromOcr(text)
    .filter((c) => c.labeled)
    .map((c) => c.value);
}

function normalizeDateCandidate(raw: string): string | null {
  const trimmed = raw.trim();

  // YYYY-MM-DD or YYYY/MM/DD
  let m = /^(\d{4})[./-](\d{1,2})[./-](\d{1,2})$/.exec(trimmed);
  if (m) {
    const iso = `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
    return parseLocalDate(iso) ? iso : null;
  }

  // DD/MM/YYYY or DD-MM-YYYY (India default)
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(trimmed);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    if (year >= 2015 && year <= 2040 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      return parseLocalDate(iso) ? iso : null;
    }
  }

  // DD MMM YYYY (e.g., 30 Dec 2026)
  m = /^(\d{1,2})[\s\-,.]+([A-Za-z]{3,9})[\s\-,.]+(\d{4})$/.exec(trimmed);
  if (m) {
    const key = m[2].toLowerCase().slice(0, 4);
    const month = MONTH_MAP[key] ?? MONTH_MAP[key.slice(0, 3)];
    const year = Number(m[3]);
    if (month && year >= 2015 && year <= 2040) {
      const iso = `${year}-${month}-${m[1].padStart(2, "0")}`;
      return parseLocalDate(iso) ? iso : null;
    }
  }

  return null;
}

function detectDates(text: string): {
  installedDate: string | null;
  warrantyExpiry: string | null;
} {
  let installedDate: string | null = null;
  let warrantyExpiry: string | null = null;

  const datePattern =
    /(\d{4}[./-]\d{1,2}[./-]\d{1,2}|\d{1,2}[./-]\d{1,2}[./-]\d{4}|\d{1,2}[\s\-,.]+[A-Za-z]{3,9}[\s\-,.]+\d{4})/g;

  for (const line of text.split(/\r?\n/)) {
    const lower = line.toLowerCase();
    const matches = line.match(datePattern);
    if (!matches) continue;

    for (const candidate of matches) {
      const iso = normalizeDateCandidate(candidate);
      if (!iso) continue;

      if (/(warranty|valid\s*(?:till|until|upto|up\s*to)|expir|exp\.?\s*date)/.test(lower)) {
        if (!warrantyExpiry) warrantyExpiry = iso;
      } else if (/(invoice|inv|bill|challan|supply|install|date)/.test(lower)) {
        if (!installedDate) installedDate = iso;
      } else if (!installedDate) {
        installedDate = iso;
      }
    }
  }

  return { installedDate, warrantyExpiry };
}

function detectInvoiceNumber(text: string): string | null {
  const regex =
    /\b(?:tax\s*invoice|invoice|inv|bill|challan|dc)\s*(?:no\.?|number|#)\s*[:#\-]?\s*([A-Za-z0-9][A-Za-z0-9/\-_]{2,30})/i;
  for (const line of text.split(/\r?\n/)) {
    const match = regex.exec(line);
    if (match?.[1]) {
      const candidate = cleanToken(match[1]);
      if (candidate.length >= 3 && /\d/.test(candidate)) {
        return candidate;
      }
    }
  }
  return null;
}

function detectTotalAmount(text: string): string | null {
  const lines = text.split(/\r?\n/);
  let bestScore = -1;
  let bestAmount: string | null = null;

  const amountRegex = /(?:₹|rs\.?|inr)?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]{2,8}(?:\.[0-9]{1,2})?)/gi;

  for (const line of lines) {
    const lower = line.toLowerCase();
    let score = 0;
    if (/(grand\s*total|net\s*payable|amount\s*payable|total\s*payable|bill\s*amount|invoice\s*total)/.test(lower)) {
      score = 100;
    } else if (/total\s*amount/.test(lower)) {
      score = 85;
    } else if (/\btotal\b/.test(lower) && !/(sub\s*total|subtotal|tax\s*total|gst\s*total|qty|quantity|discount)/.test(lower)) {
      score = 70;
    } else if (/(?:₹|\brs\.?|\binr)\s*\d/.test(lower)) {
      score = 40;
    } else {
      continue;
    }

    amountRegex.lastIndex = 0;
    const nums: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = amountRegex.exec(line)) !== null) {
      const parsed = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100000000) {
        nums.push(parsed);
      }
    }
    if (nums.length === 0) continue;

    // Usually the rightmost number on a Total line is the payable amount
    const picked = nums[nums.length - 1];
    if (score > bestScore || (score === bestScore && picked > Number(bestAmount ?? 0))) {
      bestScore = score;
      bestAmount = picked % 1 === 0 ? String(picked) : picked.toFixed(2);
    }
  }

  return bestAmount;
}

function detectQuantity(text: string): number | null {
  const match = /\b(?:qty|quantity)\s*[:#\-]?\s*(\d{1,4})\b/i.exec(text);
  if (!match?.[1]) return null;
  const qty = Number(match[1]);
  if (Number.isInteger(qty) && qty >= 1 && qty <= 5000) {
    return qty;
  }
  return null;
}

function suggestCategory(
  combinedText: string,
  categories: Category[]
): { id: string | null; name: string | null } {
  const lower = combinedText.toLowerCase();
  let bestCategory: Category | null = null;
  let bestHits = 0;

  for (const rule of CATEGORY_KEYWORDS) {
    let hits = 0;
    for (const kw of rule.keywords) {
      const pattern = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(kw)}(?:$|[^a-z0-9])`, "i");
      if (pattern.test(lower)) hits += 1;
    }
    if (hits === 0) continue;

    const matchedCategory = categories.find((cat) =>
      rule.categoryMatch.some((sub) => cat.name.toLowerCase().includes(sub))
    );
    if (matchedCategory && hits > bestHits) {
      bestHits = hits;
      bestCategory = matchedCategory;
    }
  }

  return {
    id: bestCategory?.id ?? null,
    name: bestCategory?.name ?? null,
  };
}

function buildSuggestedTitle(
  brand: string | null,
  model: string | null,
  categoryName: string | null
): string | null {
  if (brand && model) {
    if (model.toLowerCase().includes(brand.toLowerCase())) return model;
    return `${brand} ${model}`;
  }
  if (model) return model;
  if (brand && categoryName) {
    return `${brand} ${categoryName.split("&")[0].trim()}`;
  }
  if (brand) return brand;
  return null;
}

function deduplicateStrings(items: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of items) {
    const key = item.trim().toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item.trim());
  }
  return result;
}

export function parseHardwareScanResult(
  rawText: string,
  categories: Category[],
  barcodes: DecodedBarcode[] = []
): OcrExtractedFields {
  const barcodeSerials: string[] = [];
  let barcodeModel: string | null = null;

  for (const bc of barcodes) {
    const parsed = parseBarcodePayload(bc.value);
    barcodeSerials.push(...parsed.serials);
    if (!barcodeModel && parsed.model) {
      barcodeModel = parsed.model;
    }
  }

  const combinedText = [
    ...barcodes.map((b) => b.value),
    rawText,
  ]
    .filter(Boolean)
    .join("\n");

  const brand = detectBrand(combinedText);
  const model = detectModel(combinedText, barcodeModel);
  const textSerials = detectSerialsFromText(rawText);

  // Barcode-decoded serials ALWAYS come first (highest exactness!)
  const mergedSerials = deduplicateStrings([...barcodeSerials, ...textSerials]);
  const serialNumbers = mergedSerials.length > 0 ? mergedSerials.join("\n") : null;

  const { installedDate, warrantyExpiry } = detectDates(rawText);
  const invoiceNumber = detectInvoiceNumber(rawText);
  const amountInr = detectTotalAmount(rawText);
  const quantity = detectQuantity(rawText);

  const gstMatch = GSTIN_REGEX.exec(rawText.toUpperCase());
  const gstin = gstMatch?.[1] ?? null;

  const suggestedCat = suggestCategory(
    [brand, model, combinedText].filter(Boolean).join(" "),
    categories
  );
  const title = buildSuggestedTitle(brand, model, suggestedCat.name);

  const detectedFieldCount = [
    title,
    brand,
    model,
    serialNumbers,
    quantity,
    installedDate,
    warrantyExpiry,
    invoiceNumber,
    amountInr,
    gstin,
    suggestedCat.id,
  ].filter((value) => value !== null && value !== undefined).length;

  return {
    rawText,
    barcodes,
    title,
    brand,
    model,
    serialNumbers,
    quantity,
    installedDate,
    warrantyExpiry,
    invoiceNumber,
    amountInr,
    gstin,
    suggestedCategoryId: suggestedCat.id,
    suggestedCategoryName: suggestedCat.name,
    detectedFieldCount,
  };
}
