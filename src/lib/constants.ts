export const COMPANY_PROFILE = {
  name: "ORBIS INFOSYS",
  portalTitle: "Internal Hardware Tracker",
  tagline: "Innovative Technology Solutions for Business Growth",
  addressLine1: "25-25A, 2nd Floor, Amardeep Complex,",
  addressLine2: "Falshruti Nagar, Opp. Hotel Crown Palace,",
  addressLine3: "Station Road, Bharuch - 392001, Gujarat, India.",
  phone: "+91 81288 41410",
  email: "orbisinfosys@gmail.com",
  gstin: "24ATUPC9584C1ZD",
  services: [
    "Information Technology Solutions",
    "Computer Hardware & Software Support",
    "Network Installation & Maintenance",
    "IT Consulting Services",
    "Business Technology Solutions",
    "System Integration Services",
    "Technical Support & Troubleshooting",
    "Customized Business Solutions",
  ],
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

export const HARDWARE_STATUS_OPTIONS = [
  {
    value: "active",
    label: "Installed / Active",
    shortLabel: "Active",
    className: "bg-neutral-100 text-neutral-900 border-neutral-300",
    dotClassName: "bg-emerald-600",
  },
  {
    value: "under_repair",
    label: "Under Repair",
    shortLabel: "Under Repair",
    className: "bg-amber-50 text-amber-900 border-amber-200",
    dotClassName: "bg-amber-500",
  },
  {
    value: "replaced",
    label: "Replaced",
    shortLabel: "Replaced",
    className: "bg-neutral-50 text-neutral-700 border-neutral-300",
    dotClassName: "bg-neutral-500",
  },
  {
    value: "removed",
    label: "Removed",
    shortLabel: "Removed",
    className: "bg-neutral-50 text-neutral-500 border-neutral-200",
    dotClassName: "bg-neutral-400",
  },
] as const;

export type HardwareStatus = (typeof HARDWARE_STATUS_OPTIONS)[number]["value"];

export function getStatusMeta(status: string) {
  return (
    HARDWARE_STATUS_OPTIONS.find((item) => item.value === status) ??
    HARDWARE_STATUS_OPTIONS[0]
  );
}
