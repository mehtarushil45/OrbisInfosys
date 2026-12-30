import { z } from "zod";
import { ACCEPTED_UPLOAD_TYPES, MAX_UPLOAD_SIZE_BYTES } from "./constants";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters.`)
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalEmail = z
  .string()
  .trim()
  .max(160, "Email is too long.")
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => value === null || z.string().email().safeParse(value).success,
    "Please enter a valid email address."
  );

const optionalDate = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value && value.length > 0 ? value : null))
  .refine(
    (value) => value === null || /^\d{4}-\d{2}-\d{2}$/.test(value),
    "Please pick a valid date."
  );

export const clientSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Company name is required.")
    .max(160, "Company name must be under 160 characters."),
  contact_person: optionalText(120),
  phone: optionalText(40),
  email: optionalEmail,
  address: optionalText(400),
  city: optionalText(80),
  gstin: optionalText(30),
  notes: optionalText(2000),
});

export const hardwareSchema = z.object({
  client_id: z.string().uuid("Please select a client company."),
  category_id: z
    .string()
    .optional()
    .transform((value) => (value && value.length > 0 ? value : null))
    .refine(
      (value) => value === null || z.string().uuid().safeParse(value).success,
      "Please select a valid category."
    ),
  title: z
    .string()
    .trim()
    .min(1, "Hardware / item name is required.")
    .max(200, "Keep the item name under 200 characters."),
  quantity: z.coerce
    .number()
    .int("Quantity must be a whole number.")
    .min(1, "Quantity must be at least 1.")
    .max(100000, "Quantity is too large."),
  brand: optionalText(100),
  model: optionalText(120),
  serial_numbers: optionalText(2000),
  installed_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please pick a valid installation date."),
  warranty_expiry: optionalDate,
  status: z.enum(["active", "under_repair", "replaced", "removed"]),
  installed_by: optionalText(120),
  invoice_number: optionalText(100),
  amount_inr: z
    .string()
    .trim()
    .optional()
    .transform((value) => {
      if (!value) return null;
      const cleaned = value.replace(/,/g, "");
      const num = Number(cleaned);
      return Number.isFinite(num) ? num : Number.NaN;
    })
    .refine(
      (value) => value === null || (Number.isFinite(value) && value >= 0),
      "Enter a valid amount (0 or higher)."
    )
    .refine(
      (value) => value === null || value <= 9999999999.99,
      "Amount is too large."
    ),
  notes: optionalText(4000),
});

export const teamMemberSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(80, "Name must be under 80 characters."),
  phone: optionalText(30),
});

export const categorySchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(60, "Category name must be under 60 characters."),
});

export function validateUploadFile(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (
    !ACCEPTED_UPLOAD_TYPES.includes(
      file.type as (typeof ACCEPTED_UPLOAD_TYPES)[number]
    )
  ) {
    return `"${file.name}" is not supported. Upload JPG, PNG, WebP, or PDF files.`;
  }
  if (file.size <= 0) {
    return `"${file.name}" is empty.`;
  }
  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return `"${file.name}" exceeds the 10 MB limit.`;
  }
  return null;
}

export function getFirstZodError(error: z.ZodError): string {
  const first = error.issues[0];
  return first?.message ?? "Please check the highlighted fields.";
}

export function getFieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (key && !errors[String(key)]) {
      errors[String(key)] = issue.message;
    }
  }
  return errors;
}
