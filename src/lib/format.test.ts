import { describe, expect, it } from "vitest";
import {
  buildCsv,
  escapeCsvCell,
  formatDisplayDate,
  formatFileSize,
  formatInr,
  getTodayIsoDate,
  getWarrantyState,
  parseLocalDate,
  sanitizeStorageFileName,
  shiftIsoDate,
  toLocalIsoDate,
  toTelHref,
} from "./format";

describe("parseLocalDate & formatDisplayDate", () => {
  it("parses YYYY-MM-DD in local time without shifting days", () => {
    const parsed = parseLocalDate("2026-12-30");
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(11);
    expect(parsed?.getDate()).toBe(30);
  });

  it("rejects impossible dates like Feb 30", () => {
    expect(parseLocalDate("2026-02-30")).toBeNull();
  });

  it("formats dates cleanly for India", () => {
    expect(formatDisplayDate("2026-12-30")).toBe("30 Dec 2026");
    expect(formatDisplayDate(null)).toBe("—");
  });

  it("formats today as ISO date", () => {
    expect(getTodayIsoDate(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("converts pure dates, Date objects, and timestamps to local YYYY-MM-DD", () => {
    expect(toLocalIsoDate("2027-01-01")).toBe("2027-01-01");
    expect(toLocalIsoDate("2027-02-30")).toBeNull();
    expect(toLocalIsoDate(new Date(2027, 0, 1, 23, 55))).toBe("2027-01-01");
    const ts = new Date(2026, 11, 31, 0, 30);
    expect(toLocalIsoDate(ts.toISOString())).toBe("2026-12-31");
    expect(toLocalIsoDate(null)).toBeNull();
    expect(toLocalIsoDate("not-a-date")).toBeNull();
  });

  it("shifts ISO dates safely across month and year boundaries", () => {
    expect(shiftIsoDate("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftIsoDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftIsoDate("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("getWarrantyState", () => {
  const ref = new Date(2026, 11, 30); // 30 Dec 2026

  it("returns none when empty", () => {
    expect(getWarrantyState(null, ref).kind).toBe("none");
  });

  it("detects expired dates", () => {
    expect(getWarrantyState("2026-12-29", ref)).toEqual({
      kind: "expired",
      daysAgo: 1,
      label: "Expired yesterday",
    });
    expect(getWarrantyState("2026-12-20", ref)).toEqual({
      kind: "expired",
      daysAgo: 10,
      label: "Expired 10d ago",
    });
  });

  it("detects expiring today, tomorrow, and within 60 days", () => {
    expect(getWarrantyState("2026-12-30", ref)).toEqual({
      kind: "expiring",
      daysRemaining: 0,
      label: "Expires today",
    });
    expect(getWarrantyState("2026-12-31", ref)).toEqual({
      kind: "expiring",
      daysRemaining: 1,
      label: "Expires tomorrow",
    });
    expect(getWarrantyState("2027-02-28", ref)).toEqual({
      kind: "expiring",
      daysRemaining: 60,
      label: "Expires in 60d",
    });
  });

  it("marks dates beyond 60 days as active", () => {
    expect(getWarrantyState("2027-03-01", ref).kind).toBe("active");
  });
});

describe("formatting utilities", () => {
  it("formats INR values", () => {
    expect(formatInr(125000)).toBe("₹1,25,000");
    expect(formatInr(1250.5)).toBe("₹1,250.50");
    expect(formatInr(null)).toBe("—");
  });

  it("formats file sizes", () => {
    expect(formatFileSize(512)).toBe("512 B");
    expect(formatFileSize(2048)).toBe("2.0 KB");
    expect(formatFileSize(2 * 1024 * 1024)).toBe("2.0 MB");
  });

  it("sanitizes storage filenames safely", () => {
    expect(sanitizeStorageFileName("Main Gate CCTV #1 (Front).JPG")).toBe(
      "main-gate-cctv-1-front.jpg"
    );
    expect(sanitizeStorageFileName("invoice.pdf")).toBe("invoice.pdf");
  });

  it("builds tel href safely", () => {
    expect(toTelHref("+91 81288 41410")).toBe("tel:+918128841410");
    expect(toTelHref("123")).toBeNull();
  });
});

describe("CSV export helpers", () => {
  it("escapes quotes, commas, and formula prefixes", () => {
    expect(escapeCsvCell('Hikvision "Pro", 4MP')).toBe('"Hikvision ""Pro"", 4MP"');
    expect(escapeCsvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell("+91 81288 41410")).toBe("'+91 81288 41410");
  });

  it("builds multi-line CSV", () => {
    const csv = buildCsv(["Name", "Qty"], [["DVR", 1], ["Dome Camera, 2MP", 4]]);
    expect(csv).toBe('Name,Qty\r\nDVR,1\r\n"Dome Camera, 2MP",4');
  });
});
