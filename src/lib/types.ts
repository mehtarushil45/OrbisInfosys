import type { HardwareStatus } from "./constants";

export interface Category {
  id: string;
  name: string;
  sort_order: number;
  created_at: string;
}

export interface TeamMember {
  id: string;
  name: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Client {
  id: string;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  city: string | null;
  gstin: string | null;
  notes: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface ClientWithSummary extends Client {
  hardware_count: number;
  total_quantity: number;
  last_installed_date: string | null;
}

export interface HardwareAttachment {
  id: string;
  hardware_id: string;
  file_name: string;
  file_path: string;
  file_type: string;
  file_size: number;
  uploaded_by_email: string | null;
  created_at: string;
  signed_url?: string | null;
}

export interface HardwareEntry {
  id: string;
  client_id: string;
  category_id: string | null;
  title: string;
  quantity: number;
  brand: string | null;
  model: string | null;
  serial_numbers: string | null;
  installed_date: string;
  warranty_expiry: string | null;
  status: HardwareStatus;
  installed_by: string | null;
  invoice_number: string | null;
  amount_inr: number | null;
  notes: string | null;
  created_by_email: string | null;
  created_at: string;
  updated_at: string;
  client?: Pick<Client, "id" | "name" | "city"> | null;
  category?: Pick<Category, "id" | "name"> | null;
  hardware_attachments?: HardwareAttachment[];
}

export interface DashboardStats {
  totalClients: number;
  totalHardwareEntries: number;
  addedThisMonth: number;
  warrantiesExpiringSoon: number;
}
