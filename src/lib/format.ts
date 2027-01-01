import { WARRANTY_EXPIRING_WINDOW_DAYS } from "./constants";

export type WarrantyState =
  | { kind: "none"; label: string }
  | { kind: "active"; label: string; daysRemaining: number }
  | { kind: "expiring"; label: string; daysRemaining: number }
  | { kind: "expired"; label: string; daysAgo: number };

const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

/**
 * Parse a YYYY-MM-DD date string safely in local time (avoids UTC off-by-one bugs).
 */
export function parseLocalDate(dateString: string | null | undefined): Date | null {
  if (!dateString) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateString.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function getTodayIsoDate(referenceDate = new Date()): string {
  const year = referenceDate.getFullYear();
  const month = String(referenceDate.getMonth() + 1).padStart(2, "0");
  const day = String(referenceDate.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Convert a pure YYYY-MM-DD string, ISO timestamp, or Date into a local YYYY-MM-DD string.
 * Full timestamps (containing "T" or space+time) are converted to the user's local timezone.
 */
export function toLocalIsoDate(
  value: string | Date | null | undefined
): string | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : getTodayIsoDate(value);
  }
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const parsed = parseLocalDate(trimmed);
    return parsed ? getTodayIsoDate(parsed) : null;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return getTodayIsoDate(parsed);
}

/**
 * Shift a YYYY-MM-DD date string by deltaDays using local calendar arithmetic.
 */
export function shiftIsoDate(isoDate: string, deltaDays: number): string {
  const parsed = parseLocalDate(isoDate);
  if (!parsed) return isoDate;
  const shifted = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate() + deltaDays
  );
  return getTodayIsoDate(shifted);
}

export function formatDisplayDate(dateString: string | null | undefined): string {
  if (!dateString) return "—";
  const local = parseLocalDate(dateString);
  if (local) {
    const day = String(local.getDate()).padStart(2, "0");
    return `${day} ${MONTH_NAMES[local.getMonth()]} ${local.getFullYear()}`;
  }
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "—";
  const day = String(parsed.getDate()).padStart(2, "0");
  return `${day} ${MONTH_NAMES[parsed.getMonth()]} ${parsed.getFullYear()}`;
}

export function formatInr(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const numeric = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(numeric)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: numeric % 1 === 0 ? 0 : 2,
  }).format(numeric);
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(1)} MB`;
}

export function getWarrantyState(
  warrantyExpiry: string | null | undefined,
  referenceDate = new Date()
): WarrantyState {
  const expiry = parseLocalDate(warrantyExpiry);
  if (!expiry) {
    return { kind: "none", label: "No warranty date" };
  }

  const today = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );
  const diffMs = expiry.getTime() - today.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const daysAgo = Math.abs(diffDays);
    return {
      kind: "expired",
      daysAgo,
      label: daysAgo === 1 ? "Expired yesterday" : `Expired ${daysAgo}d ago`,
    };
  }

  if (diffDays === 0) {
    return { kind: "expiring", daysRemaining: 0, label: "Expires today" };
  }

  if (diffDays <= WARRANTY_EXPIRING_WINDOW_DAYS) {
    return {
      kind: "expiring",
      daysRemaining: diffDays,
      label: diffDays === 1 ? "Expires tomorrow" : `Expires in ${diffDays}d`,
    };
  }

  return {
    kind: "active",
    daysRemaining: diffDays,
    label: `Until ${formatDisplayDate(warrantyExpiry)}`,
  };
}

export function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  // Prevent Excel formula injection when users open exported CSVs
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildCsv(headers: string[], rows: unknown[][]): string {
  const headerLine = headers.map(escapeCsvCell).join(",");
  const bodyLines = rows.map((row) => row.map(escapeCsvCell).join(","));
  return [headerLine, ...bodyLines].join("\r\n");
}

export function sanitizeStorageFileName(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");
  const base = (lastDot > 0 ? fileName.slice(0, lastDot) : fileName)
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const ext = (lastDot > 0 ? fileName.slice(lastDot + 1) : "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 10);
  const safeBase = base || "file";
  return ext ? `${safeBase}.${ext}` : safeBase;
}

export function toTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[^\d+]/g, "");
  return cleaned.length >= 6 ? `tel:${cleaned}` : null;
}

export function isImageMime(fileType: string): boolean {
  return fileType.startsWith("image/");
}
