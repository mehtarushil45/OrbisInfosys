import { describe, expect, it } from "vitest";
import { extractSerialCandidatesFromOcr, parseHardwareScanResult } from "./ocr-parser";
import type { Category } from "./types";

const MOCK_CATEGORIES: Category[] = [
  { id: "cat-cctv", name: "CCTV & Security", sort_order: 10, created_at: "" },
  { id: "cat-net", name: "Networking", sort_order: 20, created_at: "" },
  { id: "cat-pc", name: "Computers & Laptops", sort_order: 30, created_at: "" },
  { id: "cat-print", name: "Printers & Scanners", sort_order: 40, created_at: "" },
  { id: "cat-ups", name: "UPS & Power", sort_order: 50, created_at: "" },
];

describe("parseHardwareScanResult", () => {
  it("extracts Hikvision CCTV box sticker details and prefers exact barcode serials", () => {
    const rawText = `
      HIKVISION
      2MP Indoor Fixed Turret Camera
      Model: DS-2CE56D0T-IRPF
      S/N: G1234567O
      Made in India
    `;
    const result = parseHardwareScanResult(rawText, MOCK_CATEGORIES, [
      { value: "G12345670", format: "CODE_128", source: "zxing" },
    ]);

    expect(result.brand).toBe("Hikvision");
    expect(result.model).toBe("DS-2CE56D0T-IRPF");
    expect(result.suggestedCategoryId).toBe("cat-cctv");
    expect(result.title).toBe("Hikvision DS-2CE56D0T-IRPF");
    // Exact barcode serial appears first
    expect(result.serialNumbers?.split("\n")[0]).toBe("G12345670");
  });

  it("parses JSON QR code payloads from OEM boxes", () => {
    const result = parseHardwareScanResult("", MOCK_CATEGORIES, [
      {
        value: '{"Model":"CP-UVR-0801E1-CS","SN":"CP8899001122"}',
        format: "QR_CODE",
        source: "native",
      },
    ]);

    expect(result.model).toBe("CP-UVR-0801E1-CS");
    expect(result.serialNumbers).toBe("CP8899001122");
  });

  it("extracts TP-Link router fields and maps to Networking category", () => {
    const rawText = `
      TP-LINK
      300Mbps Wireless N Router
      Model No.: TL-WR840N
      S/N: 2219A45001234
      MAC: A8-5E-45-12-34-56
    `;
    const result = parseHardwareScanResult(rawText, MOCK_CATEGORIES);

    expect(result.brand).toBe("TP-Link");
    expect(result.model).toBe("TL-WR840N");
    expect(result.suggestedCategoryId).toBe("cat-net");
    expect(result.serialNumbers).toContain("2219A45001234");
    expect(result.serialNumbers).toContain("A8-5E-45-12-34-56");
  });

  it("extracts Indian GST invoice details accurately", () => {
    const rawText = `
      TAX INVOICE
      Invoice No: OI/2026-27/104
      Date: 29/12/2026
      GSTIN: 24ATUPC9584C1ZD
      Item: Dell OptiPlex Desktop Qty: 2
      Warranty valid till: 29/12/2029
      Sub Total: 70,000.00
      CGST 9%: 6,300.00
      SGST 9%: 6,300.00
      Grand Total: ₹82,600.00
    `;
    const result = parseHardwareScanResult(rawText, MOCK_CATEGORIES);

    expect(result.invoiceNumber).toBe("OI/2026-27/104");
    expect(result.installedDate).toBe("2026-12-29");
    expect(result.warrantyExpiry).toBe("2029-12-29");
    expect(result.gstin).toBe("24ATUPC9584C1ZD");
    expect(result.quantity).toBe(2);
    expect(result.amountInr).toBe("82600");
    expect(result.brand).toBe("Dell");
    expect(result.suggestedCategoryId).toBe("cat-pc");
  });

  it("returns clean nulls on empty or unreadable text without crashing", () => {
    const result = parseHardwareScanResult("... --- ???", MOCK_CATEGORIES);
    expect(result.detectedFieldCount).toBe(0);
    expect(result.serialNumbers).toBeNull();
    expect(result.amountInr).toBeNull();
    expect(result.installedDate).toBeNull();
  });

  it("rejects impossible dates like 32/13/2026", () => {
    const result = parseHardwareScanResult("Invoice Date: 32/13/2026", MOCK_CATEGORIES);
    expect(result.installedDate).toBeNull();
  });
});

describe("extractSerialCandidatesFromOcr", () => {
  it("extracts labeled and split-line serial numbers first", () => {
    const text = `
      S/N:
      G987654321
      Service Tag: 7H9K2X3
      Power: 12V 2A 50Hz 1080P 2MP
    `;
    const candidates = extractSerialCandidatesFromOcr(text);
    const labeled = candidates.filter((c) => c.labeled).map((c) => c.value);

    expect(labeled).toContain("G987654321");
    expect(labeled).toContain("7H9K2X3");
    expect(candidates.some((c) => /^(12V|50Hz|1080P|2MP)$/i.test(c.value))).toBe(false);
  });

  it("extracts bare unlabeled serial text from a cropped photo", () => {
    const candidates = extractSerialCandidatesFromOcr("DS2026ABC8891");
    expect(candidates).toEqual([{ value: "DS2026ABC8891", labeled: false }]);
  });
});
