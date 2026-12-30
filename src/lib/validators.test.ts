import { describe, expect, it } from "vitest";
import {
  clientSchema,
  hardwareSchema,
  validateUploadFile,
} from "./validators";

const SAMPLE_UUID = "11111111-1111-4111-8111-111111111111";

describe("clientSchema", () => {
  it("accepts a minimal client with only company name", () => {
    const result = clientSchema.safeParse({ name: "Company A" });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.name).toBe("Company A");
      expect(result.data.email).toBeNull();
      expect(result.data.phone).toBeNull();
    }
  });

  it("rejects empty company name and invalid email", () => {
    expect(clientSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(
      clientSchema.safeParse({ name: "Company A", email: "not-an-email" }).success
    ).toBe(false);
  });
});

describe("hardwareSchema", () => {
  it("parses valid CCTV entry with optional amount & commas", () => {
    const result = hardwareSchema.safeParse({
      client_id: SAMPLE_UUID,
      category_id: "",
      title: "Hikvision 8-Ch DVR + 4 Dome Cameras",
      quantity: "4",
      installed_date: "2026-12-30",
      warranty_expiry: "2027-12-30",
      status: "active",
      amount_inr: "18,500",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.quantity).toBe(4);
      expect(result.data.category_id).toBeNull();
      expect(result.data.amount_inr).toBe(18500);
    }
  });

  it("rejects invalid quantity, negative amount, or bad client id", () => {
    expect(
      hardwareSchema.safeParse({
        client_id: "bad-id",
        title: "Camera",
        quantity: 1,
        installed_date: "2026-12-30",
        status: "active",
      }).success
    ).toBe(false);

    expect(
      hardwareSchema.safeParse({
        client_id: SAMPLE_UUID,
        title: "Camera",
        quantity: 0,
        installed_date: "2026-12-30",
        status: "active",
      }).success
    ).toBe(false);

    expect(
      hardwareSchema.safeParse({
        client_id: SAMPLE_UUID,
        title: "Camera",
        quantity: 1,
        installed_date: "2026-12-30",
        status: "active",
        amount_inr: "-100",
      }).success
    ).toBe(false);
  });
});

describe("validateUploadFile", () => {
  it("allows supported images and PDFs up to 10 MB", () => {
    expect(
      validateUploadFile({ name: "photo.jpg", type: "image/jpeg", size: 50000 })
    ).toBeNull();
    expect(
      validateUploadFile({ name: "bill.pdf", type: "application/pdf", size: 102400 })
    ).toBeNull();
  });

  it("rejects unsupported types and oversized files", () => {
    expect(
      validateUploadFile({ name: "script.exe", type: "application/octet-stream", size: 100 })
    ).not.toBeNull();
    expect(
      validateUploadFile({ name: "huge.png", type: "image/png", size: 11 * 1024 * 1024 })
    ).not.toBeNull();
    expect(
      validateUploadFile({ name: "empty.png", type: "image/png", size: 0 })
    ).not.toBeNull();
  });
});
