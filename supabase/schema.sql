-- ============================================================================
-- Orbis Infosys — Internal Hardware & Client Tracker
-- Production Database Schema for Supabase (PostgreSQL)
--
-- How to run:
--   1. Open your Supabase project -> SQL Editor -> New query
--   2. Paste this entire file and click "Run"
--   3. Safe to re-run: all statements are idempotent.
--
-- Access model:
--   No RBAC. Every authenticated team member has identical full access
--   (view, add, edit, delete, upload files). Unauthenticated visitors
--   have zero access.
-- ============================================================================

-- 1. Tables -------------------------------------------------------------------

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) > 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.team_members (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(trim(name)) > 0),
  phone text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  contact_person text,
  phone text,
  email text,
  address text,
  city text,
  gstin text,
  notes text,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hardware_entries (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  title text not null check (char_length(trim(title)) > 0),
  quantity integer not null default 1 check (quantity > 0 and quantity <= 100000),
  brand text,
  model text,
  serial_numbers text,
  installed_date date not null default current_date,
  warranty_expiry date,
  status text not null default 'active'
    check (status in ('active', 'under_repair', 'replaced', 'removed')),
  installed_by text,
  invoice_number text,
  amount_inr numeric(12, 2) check (amount_inr is null or amount_inr >= 0),
  notes text,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.hardware_attachments (
  id uuid primary key default gen_random_uuid(),
  hardware_id uuid not null references public.hardware_entries(id) on delete cascade,
  file_name text not null,
  file_path text not null unique,
  file_type text not null,
  file_size integer not null check (file_size > 0 and file_size <= 10485760),
  uploaded_by_email text,
  created_at timestamptz not null default now()
);

-- 2. Indexes ------------------------------------------------------------------

create index if not exists idx_clients_name_lower
  on public.clients (lower(name));

create index if not exists idx_clients_updated_at
  on public.clients (updated_at desc);

create index if not exists idx_hardware_client_id
  on public.hardware_entries (client_id);

create index if not exists idx_hardware_category_id
  on public.hardware_entries (category_id);

create index if not exists idx_hardware_installed_date
  on public.hardware_entries (installed_date desc, created_at desc);

create index if not exists idx_hardware_warranty_expiry
  on public.hardware_entries (warranty_expiry)
  where warranty_expiry is not null;

create index if not exists idx_hardware_status
  on public.hardware_entries (status);

create index if not exists idx_attachments_hardware_id
  on public.hardware_attachments (hardware_id);

-- 3. Automatic Timestamp Triggers --------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_clients_updated_at on public.clients;
create trigger trg_clients_updated_at
  before update on public.clients
  for each row execute function public.set_updated_at();

drop trigger if exists trg_hardware_updated_at on public.hardware_entries;
create trigger trg_hardware_updated_at
  before update on public.hardware_entries
  for each row execute function public.set_updated_at();

-- Keep parent client's updated_at fresh whenever hardware is added/edited/removed
create or replace function public.touch_parent_client()
returns trigger
language plpgsql
as $$
begin
  if (tg_op = 'DELETE') then
    update public.clients set updated_at = now() where id = old.client_id;
    return old;
  else
    update public.clients set updated_at = now() where id = new.client_id;
    if (tg_op = 'UPDATE' and old.client_id is distinct from new.client_id) then
      update public.clients set updated_at = now() where id = old.client_id;
    end if;
    return new;
  end if;
end;
$$;

drop trigger if exists trg_hardware_touch_client on public.hardware_entries;
create trigger trg_hardware_touch_client
  after insert or update or delete on public.hardware_entries
  for each row execute function public.touch_parent_client();

-- 4. Row-Level Security (All authenticated members = full equal access) -------

alter table public.categories enable row level security;
alter table public.team_members enable row level security;
alter table public.clients enable row level security;
alter table public.hardware_entries enable row level security;
alter table public.hardware_attachments enable row level security;

drop policy if exists "Team full access to categories" on public.categories;
create policy "Team full access to categories"
  on public.categories
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Team full access to team_members" on public.team_members;
create policy "Team full access to team_members"
  on public.team_members
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Team full access to clients" on public.clients;
create policy "Team full access to clients"
  on public.clients
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Team full access to hardware_entries" on public.hardware_entries;
create policy "Team full access to hardware_entries"
  on public.hardware_entries
  for all
  to authenticated
  using (true)
  with check (true);

drop policy if exists "Team full access to hardware_attachments" on public.hardware_attachments;
create policy "Team full access to hardware_attachments"
  on public.hardware_attachments
  for all
  to authenticated
  using (true)
  with check (true);

-- 5. Private Storage Bucket for Photos & Invoice PDFs -------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'hardware-files',
  'hardware-files',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Team read hardware files" on storage.objects;
create policy "Team read hardware files"
  on storage.objects
  for select
  to authenticated
  using (bucket_id = 'hardware-files');

drop policy if exists "Team upload hardware files" on storage.objects;
create policy "Team upload hardware files"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'hardware-files');

drop policy if exists "Team update hardware files" on storage.objects;
create policy "Team update hardware files"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'hardware-files')
  with check (bucket_id = 'hardware-files');

drop policy if exists "Team delete hardware files" on storage.objects;
create policy "Team delete hardware files"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'hardware-files');

-- 6. Default Hardware Categories (Real Lookup List — No Demo Clients) ---------

insert into public.categories (name, sort_order) values
  ('CCTV & Security', 10),
  ('Networking', 20),
  ('Computers & Laptops', 30),
  ('Printers & Scanners', 40),
  ('UPS & Power', 50),
  ('Software & Licenses', 60),
  ('Cabling & Accessories', 70),
  ('Other', 80)
on conflict (name) do nothing;
