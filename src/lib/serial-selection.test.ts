import { describe, expect, it } from "vitest";
import {
  buildSavedSerialSet,
  extractGs1Serial,
  extractOcrLabeledSerials,
  filterOcrSerialCandidates,
  isDuplicateSerial,
  isValidSerialValue,
  selectSerialFromScan,
  validateSerialLengthError,
} from "./serial-selection";

describe("selectSerialFromScan — exclusions", () => {
  it("excludes EAN/UPC product codes, MAC addresses, IMEIs, part numbers, and model numbers", () => {
    const outcome = selectSerialFromScan(
      [
        { text: "8901234567890", format: "EAN13" },
        { text: "01234565", format: "EAN8" },
        { text: "036000291452", format: "UPCA" },
        { text: "A8:5E:45:12:34:56", format: "Code128" },
        { text: "490154203237518", format: "Code128" }, // Luhn-valid 15-digit IMEI
        { text: "P/N: 99AB-102", format: "Code128" },
        { text: "Model: DS-2CE56D0T-IRPF", format: "Code128" },
        { text: "CUSTOM-M1", format: "Code39" }, // matches knownModel
        { text: "https://example.com/register", format: "QRCode" },
      ],
      { knownModel: "CUSTOM-M1" }
    );

    expect(outcome.status).toBe("ocr_fallback");
    expect(outcome.excluded.map((e) => e.reason)).toEqual([
      "product_code",
      "product_code",
      "product_code",
      "mac_address",
      "imei",
      "part_number",
      "model_number",
      "model_number",
      "url",
    ]);
  });

  it("excludes GTIN-valid EAN-13 digits even if read inside Code128 or ITF", () => {
    const outcome = selectSerialFromScan([
      { text: "4006381333931", format: "Code128" },
      { text: "4006381333931", format: "ITF" },
    ]);

    expect(outcome.status).toBe("ocr_fallback");
    expect(outcome.excluded.every((e) => e.reason === "product_code")).toBe(true);
  });
});

describe("selectSerialFromScan — labels inside code data (3a)", () => {
  it("auto-selects exactly one serial labeled with S/N, Serial No, or Service Tag", () => {
    expect(
      selectSerialFromScan([
        { text: "8901234567890", format: "EAN13" },
        { text: "S/N: G12-345/67", format: "Code128" },
      ])
    ).toMatchObject({
      status: "auto",
      serial: { value: "G12-345/67", format: "Code128", source: "barcode_label" },
    });

    expect(
      selectSerialFromScan([{ text: "Serial No: CP88990011", format: "QRCode" }])
    ).toMatchObject({
      status: "auto",
      serial: { value: "CP88990011", source: "barcode_label" },
    });

    expect(
      selectSerialFromScan([{ text: "Service Tag: 7H9K2X3", format: "DataMatrix" }])
    ).toMatchObject({
      status: "auto",
      serial: { value: "7H9K2X3", source: "barcode_label" },
    });
  });

  it("extracts GS1 AI (21) from both HRI parenthesized and raw FNC1 streams", () => {
    expect(extractGs1Serial("(01)08901234567891(21)SN-2026/01(17)281231")).toBe(
      "SN-2026/01"
    );
    expect(
      extractGs1Serial("010890123456789121ABC99887\x1D17281231", "]d2")
    ).toBe("ABC99887");

    const outcome = selectSerialFromScan([
      {
        text: "(01)08901234567891(21)DMX-445566",
        format: "DataMatrix",
        symbologyIdentifier: "]d2",
      },
    ]);
    expect(outcome).toMatchObject({
      status: "auto",
      serial: { value: "DMX-445566", detail: "GS1 (21)" },
    });
  });

  it("extracts serial from JSON QR payload and URL ?sn= parameter", () => {
    expect(
      selectSerialFromScan([
        { text: '{"Model":"TL-WR840N","SN":"2219A45001234"}', format: "QRCode" },
      ])
    ).toMatchObject({
      status: "auto",
      serial: { value: "2219A45001234" },
    });

    expect(
      selectSerialFromScan([
        { text: "https://vendor.example/info?sn=HIK99887766", format: "QRCode" },
      ])
    ).toMatchObject({
      status: "auto",
      serial: { value: "HIK99887766" },
    });
  });

  it("asks the user to pick when multiple labeled serials are found", () => {
    const outcome = selectSerialFromScan([
      { text: "S/N: UNIT-001", format: "Code128" },
      { text: "S/N: UNIT-002", format: "Code128" },
    ]);
    expect(outcome.status).toBe("pick");
    if (outcome.status === "pick") {
      expect(outcome.reason).toBe("multiple_confirmed");
      expect(outcome.candidates.map((c) => c.value)).toEqual([
        "UNIT-001",
        "UNIT-002",
      ]);
    }
  });
});

describe("selectSerialFromScan — OCR label matching (3b) and no-guess rule", () => {
  it("never auto-selects unlabeled barcodes without OCR label confirmation", () => {
    const outcome = selectSerialFromScan([
      { text: "G12345670", format: "Code128" },
    ]);
    expect(outcome.status).toBe("pick");
    if (outcome.status === "pick") {
      expect(outcome.reason).toBe("unlabeled_barcodes");
      expect(outcome.candidates.map((c) => c.value)).toEqual(["G12345670"]);
    }
  });

  it("matches printed S/N label via OCR against unlabeled barcodes and preserves barcode characters", () => {
    const ocrText = `
      HIKVISION
      P/N: 311302221
      S/N: G01S099
    `;
    const outcome = selectSerialFromScan(
      [
        { text: "311302221", format: "Code93" },
        { text: "G015099", format: "Code128" },
      ],
      { ocrText }
    );
    expect(outcome).toMatchObject({
      status: "auto",
      serial: { value: "G015099", source: "barcode_ocr_match" },
    });
  });

  it("extracts next-line OCR label values for S/N, Serial No, and Service Tag", () => {
    expect(
      extractOcrLabeledSerials("Service Tag:\n7H9K2X3\nSerial No: SN-1122/33")
    ).toEqual(["7H9K2X3", "SN-1122/33"]);
  });

  it("asks the user to pick when OCR matches more than one barcode", () => {
    const outcome = selectSerialFromScan(
      [
        { text: "G015099", format: "Code128" },
        { text: "G01S099", format: "Code39" },
      ],
      { ocrText: "S/N: G015099" }
    );
    expect(outcome.status).toBe("pick");
    if (outcome.status === "pick") {
      expect(outcome.reason).toBe("multiple_ocr_match");
    }
  });
});

describe("serial length/charset validation and duplicate checks", () => {
  it("accepts 5 to 30 chars including hyphens and slashes, rejects out-of-range or invalid chars", () => {
    expect(isValidSerialValue("A1-2/")).toBe(true); // 5 chars
    expect(validateSerialLengthError("A1-2/")).toBeNull();
    expect(validateSerialLengthError("1".repeat(30))).toBeNull();

    expect(isValidSerialValue("A123")).toBe(false); // 4 chars
    expect(validateSerialLengthError("A123")).not.toBeNull();
    expect(isValidSerialValue("A".repeat(30) + "1")).toBe(false); // 31 chars
    expect(validateSerialLengthError("A".repeat(30) + "1")).not.toBeNull();
    expect(validateSerialLengthError("ABC@123")).not.toBeNull();
  });

  it("detects duplicates case-insensitively across multiline saved serials", () => {
    const saved = buildSavedSerialSet([
      "G12345670\nCP-8899/01",
      "  7H9K2X3  ",
      null,
    ]);
    expect(isDuplicateSerial("g12345670", saved)).toBe(true);
    expect(isDuplicateSerial(" cp-8899/01 ", saved)).toBe(true);
    expect(isDuplicateSerial("NEW-99999", saved)).toBe(false);
  });
});

describe("filterOcrSerialCandidates", () => {
  it("excludes MAC, IMEI, GTIN, P/N, Model, and knownModel lines from OCR fallback", () => {
    const ocr = `
      HIKVISION
      Model: DS-2CE56D0T-IRPF
      CUSTOM-M1
      P/N: 311302221
      MAC: A8:5E:45:12:34:56
      IMEI: 490154203237518
      8901234567890
      S/N: G01509988
      4006381333931
      AB12CD34
    `;
    const result = filterOcrSerialCandidates(ocr, { knownModel: "CUSTOM-M1" });
    expect(result.labeled).toEqual(["G01509988"]);
    expect(result.unlabeled).toEqual(["AB12CD34"]);
  });

  it("keeps unlabeled tokens separate from labeled serials so the UI never guesses", () => {
    const result = filterOcrSerialCandidates("LOT 998877\nCODE X7Y8Z9");
    expect(result.labeled).toEqual([]);
    expect(result.unlabeled).toContain("X7Y8Z9");
  });
});
