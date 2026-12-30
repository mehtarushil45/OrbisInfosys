export const COMPANY_PROFILE = {
  name: "ORBIS INFOSYS",
  portalTitle: "Hardware Tracker",
} as const;

export const STORAGE_BUCKET = "hardware-files";

export const MAX_UPLOAD_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export const ACCEPTED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export const ACCEPTED_UPLOAD_EXTENSIONS = ".jpg,.jpeg,.png,.webp,.pdf";

export const WARRANTY_EXPIRING_WINDOW_DAYS = 60;

export type HardwareStatus = "active" | "under_repair" | "replaced" | "removed";
