# Orbis Infosys — Internal Hardware Tracker (Web App & Mobile PWA)

A fast, zero-cost, mobile-first internal web application and installable **Progressive Web App (PWA)** built for the **Orbis Infosys** team (`< 10` members, equal access, **no RBAC**). Team members log client companies and supplied hardware (CCTV, networking, computers, printers, UPS, cabling, software), scan product serial numbers directly in the browser with **zero image storage**, attach site photos and invoice PDFs, filter activity by date via a built-in **Calendar**, print client summaries, and export full or date-filtered CSV/JSON backups.

- **Live URL:** `https://orbis-infosys.vercel.app`
- **Repository:** `https://github.com/mehtarushil45/OrbisInfosys.git` (branch `main`)
- **Running Cost:** ₹0 / month (Vercel Hobby + Supabase Free Tier)
- **Theme:** Strict light theme (porcelain `#F2F6F7`, white `#FFFFFF`, Orbis teal `#06323B` / `#0B5563` / `#117A8B`; red `#DC2626` reserved for destructive actions, alerts, and expired warranty)
- **Production App:** Zero demo/fake client data seeded

---

## Table of Contents

1. [Languages, Tools & Technology Stack](#1-languages-tools--technology-stack)
2. [System Architecture Diagrams](#2-system-architecture-diagrams)
3. [Frontend — Tabs, Pages & UI Architecture](#3-frontend--tabs-pages--ui-architecture)
4. [Backend & Database (Supabase PostgreSQL)](#4-backend--database-supabase-postgresql)
5. [Private File Storage Architecture](#5-private-file-storage-architecture)
6. [Mobile App (PWA) Architecture](#6-mobile-app-pwa-architecture)
7. [Serial Number Scanning Engine & Problems Solved](#7-serial-number-scanning-engine--problems-solved)
8. [Core Concepts & Engineering Patterns Used](#8-core-concepts--engineering-patterns-used)
9. [Project Folder Structure](#9-project-folder-structure)
10. [Local Setup Guide](#10-local-setup-guide)
11. [Deployment Workflow (GitHub → Vercel)](#11-deployment-workflow-github--vercel)
12. [Testing & Verification](#12-testing--verification)
13. [Security, Free-Tier Limits & Operational Notes](#13-security-free-tier-limits--operational-notes)

---

## 1. Languages, Tools & Technology Stack

### Programming & Markup Languages
| Language | Where Used |
| --- | --- |
| **TypeScript (`5.9`)** | All React components, App Router pages, hooks, validators, scanner logic, tests, and config |
| **SQL (PostgreSQL / PL/pgSQL)** | Database schema, constraints, indexes, triggers, Row-Level Security (RLS) policies, and storage policies (`supabase/schema.sql`) |
| **CSS (Tailwind CSS v4)** | Light-theme design tokens, frosted glass effects, safe-area insets, print styles (`src/app/globals.css`) |
| **JavaScript (ES)** | Service worker (`public/sw.js`) |
| **WebAssembly (WASM)** | Self-hosted `zxing_reader.wasm` (`958,792` bytes) for fast in-browser multi-barcode decoding |
| **JSON** | Package configuration, Vercel region config, and backup export format |

### Core Frameworks & Runtime Dependencies
| Tool / Package | Version | Role |
| --- | --- | --- |
| **Next.js (App Router, Turbopack)** | `16.5.3` | Frontend framework, static prerendering, dynamic routes, `proxy.ts` middleware, `manifest.ts` |
| **React / React DOM** | `19.3.1` | UI rendering, hooks (`useSyncExternalStore`, Context SWR store) |
| **Tailwind CSS (`@tailwindcss/postcss`)** | `4.3.5` | Utility-first styling with canonical v4 classes |
| **Lucide React** | `1.96.0` | Icon system across navigation, cards, modals, and forms |
| **Zod** | `4.6.7` | Strict schema validation for clients, hardware, categories, and file uploads |
| **`@supabase/supabase-js`** | `2.121.0` | Postgres queries, Auth, and Storage client |
| **`@supabase/ssr`** | `0.12.7` | Cookie-based SSR/browser session integration for Next.js App Router |
| **`zxing-wasm`** | `3.1.9` | Self-hosted multi-symbol barcode/QR/DataMatrix decoder (up to 24 symbols per frame) |
| **`tesseract.js`** | `7.0.0` | In-browser OCR engine (reused Web Worker) for printed `S/N` label matching & fallback reading |

### Development, Design, Testing & Hosting Tools
| Tool | Purpose |
| --- | --- |
| **Vitest (`5.1.2`)** | Unit testing (`44/44` tests across 4 files) |
| **ESLint (`9`) + `eslint-config-next`** | Static linting (`--max-warnings=0`) |
| **Git & GitHub** | Version control and automated deployment trigger |
| **Vercel (Hobby Plan, `bom1` Mumbai)** | HTTPS hosting, CDN, automatic builds on push to `main` |
| **Supabase (Free Tier, Mumbai)** | Managed PostgreSQL, Auth, and private S3-compatible object storage |
| **Google Stitch** | UI design exploration (`DESIGN.md`, mobile Home frosted glass layout reference) |
| **Browser Canvas / Web Audio / Vibration APIs** | Frame cropping, grayscale contrast/Otsu image preprocessing, success/error tones, haptic feedback |

---

## 2. System Architecture Diagrams

### A. High-Level System Architecture

```mermaid
flowchart TD
    User["Employee Device (Android PWA / iPhone PWA / Desktop Browser)"]
    SW["Service Worker (public/sw.js, orbis-static-v2)"]
    Offline["/offline Fallback Page"]
    Vercel["Vercel Hosting (Region: bom1 Mumbai, HTTPS)"]
    Proxy["src/proxy.ts (Cookie-Only Session Guard)"]
    Portal["Next.js 16 App + PortalProvider (SWR In-Memory Cache)"]
    Scanner["In-Memory Scanner (zxing-wasm + Tesseract.js Worker)"]
    Auth["Supabase Auth (Email/Password, Public Sign-Up Off)"]
    DB["Supabase PostgreSQL (5 Tables + Triggers + RLS)"]
    Storage["Supabase Storage (Private Bucket: hardware-files)"]

    User --> SW
    SW -->|"Static JS/CSS/WASM/Icons"| User
    SW -->|"Navigation while offline"| Offline
    SW -->|"Online requests"| Vercel
    Vercel --> Proxy
    Proxy --> Portal
    Portal --> Auth
    Portal --> DB
    Portal --> Storage
    User -->|"Zero images saved"| Scanner
    Scanner -->|"Confirmed serial text only"| Portal
```

### B. Authentication & Request Flow

```mermaid
sequenceDiagram
    participant B as Browser / PWA
    participant P as src/proxy.ts (Edge/Server)
    participant S as PortalProvider (Client)
    participant A as Supabase Auth
    participant D as Supabase Postgres / Storage

    B->>P: Request page (e.g. /clients)
    alt Static asset, sw.js, manifest.webmanifest, or .wasm
        P-->>B: Bypass auth redirect
    else /offline, /login, /setup, /auth/callback
        P-->>B: Allow public route
    else Protected route with no session cookie
        P-->>B: Redirect to /login?next=/clients
    else Session cookie present
        P-->>B: Serve page instantly (no blocking auth network hop)
        S->>A: Verify session (getSession / onAuthStateChange)
        S->>D: Parallel queries (clients, hardware, categories, team_members)
        D-->>S: RLS checks authenticated role and returns rows
        S-->>B: Cache in memory (20s stale window) and render
    end
```

### C. Database Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    CATEGORIES ||--o{ HARDWARE_ENTRIES : "categorizes (ON DELETE SET NULL)"
    CLIENTS ||--o{ HARDWARE_ENTRIES : "owns (ON DELETE CASCADE)"
    HARDWARE_ENTRIES ||--o{ HARDWARE_ATTACHMENTS : "has files (ON DELETE CASCADE)"

    CATEGORIES {
        uuid id PK
        text name UK
        integer sort_order
        timestamptz created_at
    }

    TEAM_MEMBERS {
        uuid id PK
        text name UK
        text phone
        boolean is_active
        timestamptz created_at
    }

    CLIENTS {
        uuid id PK
        text name
        text contact_person
        text phone
        text email
        text address
        text city
        text gstin "hidden in UI, preserved on edit"
        text notes
        text created_by_email
        timestamptz created_at
        timestamptz updated_at "auto-updated by trigger"
    }

    HARDWARE_ENTRIES {
        uuid id PK
        uuid client_id FK
        uuid category_id FK
        text title
        integer quantity "1..100000"
        text brand
        text model
        text serial_numbers "newline-separated"
        date installed_date
        date warranty_expiry
        text status "active | under_repair | replaced | removed"
        text installed_by
        text invoice_number
        numeric amount_inr "numeric(12,2)"
        text notes
        text created_by_email
        timestamptz created_at
        timestamptz updated_at
    }

    HARDWARE_ATTACHMENTS {
        uuid id PK
        uuid hardware_id FK
        text file_name
        text file_path UK "bucket: hardware-files"
        text file_type "jpg | png | webp | pdf"
        integer file_size "max 10 MB"
        text uploaded_by_email
        timestamptz created_at
    }
```

### D. Serial Number Scanning & Selection Flow

```mermaid
flowchart TD
    Input["Camera Frame, Take Photo (native rear camera), or Pick Photo"]
    ZX["zxing-wasm: Decode up to 24 symbols in memory"]
    Filter["Exclude EAN/UPC, GTIN, MAC, IMEI, P/N, Model, URL, dates, stop-words"]
    Rule3a{"Labeled serial inside code?\n(S/N, Serial No, Service Tag, GS1 AI 21, JSON QR, ?sn=)"}
    HasUnlabeled{"Any valid unlabeled codes?"}
    OCR["Two-pass Tesseract.js OCR (high-res grayscale AUTO -> SPARSE_TEXT + Otsu)"]
    Match["Match printed S/N label to decoded codes (look-alike check: 0/O, 1/I, 5/S, 8/B, 2/Z)"]
    OcrFilter["filterOcrSerialCandidates: Exclude MAC, IMEI, GTIN, P/N, Model, knownModel"]
    Auto["Auto-fill (ONLY when exactly 1 candidate is confirmed)"]
    Pick["Show candidate list — user taps the right serial (never guesses)"]
    Manual["Editable input / Type Manually (5-30 chars: A-Z, 0-9, -, /)"]
    Dup{"Duplicate in form or Supabase?"}
    ErrDup["Block and show 'Already scanned'"]
    Save["Save (on error, keep value on screen with 'Retry Save')"]

    Input --> ZX
    ZX --> Filter
    Filter --> Rule3a
    Rule3a -->|"Exactly 1"| Auto
    Rule3a -->|"2+"| Pick
    Rule3a -->|"0"| HasUnlabeled
    HasUnlabeled -->|"1+"| OCR
    OCR --> Match
    Match -->|"Exactly 1 (no look-alike clash)"| Auto
    Match -->|"0 or 2+ / look-alike clash"| Pick
    HasUnlabeled -->|"0"| OCR
    OCR --> OcrFilter
    OcrFilter -->|"1 labeled S/N"| Auto
    OcrFilter -->|"Multiple or unlabeled"| Pick
    OcrFilter -->|"None found"| Manual
    Auto --> Dup
    Pick --> Dup
    Manual --> Dup
    Dup -->|"Yes"| ErrDup
    Dup -->|"No"| Save
```

### E. PWA Caching & Offline Flow

```mermaid
flowchart LR
    Req["Incoming GET Request"]
    Origin{"Same origin?"}
    Skip["Bypass SW (Network Only)"]
    Nav{"Page Navigation?"}
    Static{"/_next/static/, /wasm/, image, font?"}
    NetFirst["Network First -> /offline fallback"]
    CacheFirst["Cache First (orbis-static-v2) -> Network & Store"]

    Req --> Origin
    Origin -->|"No (Supabase API/Storage)"| Skip
    Origin -->|"Yes"| Nav
    Nav -->|"Yes (and not /auth/*)"| NetFirst
    Nav -->|"No"| Static
    Static -->|"Yes"| CacheFirst
    Static -->|"No (/sw.js, /_next/data/*)"| Skip
```

### F. Deployment Workflow (CI/CD)

```mermaid
flowchart LR
    Local["Local Dev (VS Code / Next.js + Vitest + ESLint + TSC)"]
    Verify["Verify: test -> typecheck -> eslint -> build"]
    Git["git commit & git push origin main"]
    GH["GitHub (mehtarushil45/OrbisInfosys)"]
    Vercel["Vercel Build (Turbopack, Region: bom1 Mumbai)"]
    Live["Live HTTPS (orbis-infosys.vercel.app)"]
    PWA["Installed Phones (SW updates on next foreground visit)"]

    Local --> Verify --> Git --> GH --> Vercel --> Live --> PWA
```

---

## 3. Frontend — Tabs, Pages & UI Architecture

### Navigation Layout
- **Desktop Sidebar (`md+`):** Official Orbis Infosys logo + 5 clean navigation links (**Dashboard**, **Clients**, **Hardware**, **Calendar**, **Settings**). *(The sidebar `+ Add Hardware` button and footer `Sign Out` button were removed for a cleaner layout; `Sign Out` lives in **Settings**.)*
- **Mobile Top Bar:** Logo on root tabs; Back button + page title on detail/sub-pages. *(No top Refresh or Account buttons; pull-to-refresh handles refreshing on non-form pages.)*
- **Mobile Bottom Dock:** Floating frosted 5-tab bar with equal items (**Home**, **Clients**, **Hardware**, **Calendar**, **Settings**). *(Center `+ Add` tab removed.)*

### Complete Route Table (14 Routes)
| Route | Render Type | Description |
| --- | --- | --- |
| `/` | Static (`○`) | **Dashboard (Home):** Global search, **Add Hardware** & **Add Client** quick actions, 2×2 frosted glass bento metrics (**Clients**, **Hardware**, **This Month**, **Today**), and recent hardware cards. |
| `/clients` | Static (`○`) | **Clients Directory:** Search (name, contact, phone, city, address), sort (`Recent` / `A–Z`), tap-to-call `tel:` links, item count, `Open` / `+ Add` buttons, and in-tab **Add Client** modal (`ClientFormModal`). |
| `/clients/[id]` | Dynamic (`ƒ`) | **Client Detail:** Contact details (`Contact`, `Phone`, `Email` — **GSTIN removed**), address/notes, category-filtered hardware history, photo thumbnails (lazily fetched with signed URLs), edit/delete client, link to printable summary. |
| `/clients/[id]/print` | Dynamic (`ƒ`) | **Printable Summary:** Clean print stylesheet with Orbis Infosys logo, client info (**GSTIN removed**), hardware table, totals, and print actions. |
| `/hardware` | Static (`○`) | **Hardware Directory:** Desktop table & mobile cards, search, Category filter (deduplicated `Other`), Warranty filter (`Expiring Soon`, `Expired`, `Valid`), `Today` filter pill, member filter, and in-tab **Add Hardware** modal (`HardwareFormModal`). |
| `/hardware/new` | Static (`○`) | **Add Hardware Page:** Standalone form for direct links (Dashboard, Client Detail, Client cards, Android shortcuts). Supports `?clientId=` and `?duplicateFrom=`. |
| `/hardware/[id]` | Dynamic (`ƒ`) | **Hardware Detail:** Full specs, **Amount** (formatted INR), copyable serial numbers, direct **Scan Serial** modal, attachment gallery with lightbox, upload more files, **Edit**, **Delete** (`Duplicate` button removed). |
| `/hardware/[id]/edit` | Dynamic (`ƒ`) | **Edit Hardware:** Reuses `HardwareForm` to edit fields and attach additional photos/PDFs. |
| `/calendar` | Static (`○`) | **Calendar Tab:** Shared `DateFilterPicker` (`Today`, `Yesterday`, `Last 7 Days`, `This Month`, `All Time`), day stepper, expandable month calendar with activity dots, `Single Day` / `Date Range` (`From` / `To`), `All / Clients / Hardware` switch, and search. |
| `/settings` | Static (`○`) | **Settings Tab:** **Categories** management (add/delete), **Backup** with shared `DateFilterPicker` (defaults to **All Time**, live preview counts, CSV/JSON exports), **Mobile App** (`InstallAppCard`), and **Account** (`Sign Out`). *(Team management section removed.)* |
| `/login` | Static (`○`) | **Sign In:** Email/password Supabase Auth form with official Orbis logo. |
| `/offline` | Static (`○`) | **Offline Fallback:** Public light-theme retry screen served by the service worker when offline. |
| `/setup` | Static (`○`) | **Setup Guard:** Displayed only if Supabase environment variables are missing. |
| `/auth/callback` | Dynamic (`ƒ`) | Supabase Auth callback route handler. |
| `/manifest.webmanifest` | Static (`○`) | Web App Manifest generated from `src/app/manifest.ts`. |

*(Additional UI overlays: `ClientFormModal`, `HardwareFormModal`, `SerialScannerModal`, `ConfirmDialog`, photo lightbox in `AttachmentGallery`, and `ToastProvider` notifications.)*

### UI Design System & Mobile Ergonomics
- **Strict Light Theme:** `color-scheme: light` enforced on `:root` and form controls; autofill styled white/dark-ink so browser dark mode never breaks contrast.
- **Colors:** Porcelain `#F2F6F7` canvas, `#FFFFFF` cards, Orbis deep teal `#06323B`, brand teal `#0B5563`, ink `#0A1417`, muted slate `#526368`, border `#DFE7EA`, destructive `#DC2626`.
- **Official Logo:** Trimmed transparent PNG `public/orbis-logo.png` (`433×133`), rendered via `BrandLogo.tsx`.
- **Touch & Form UX:** `44px+` minimum tap targets, `16px` (`text-base sm:text-sm`) mobile inputs to prevent iOS Safari auto-zoom, `touch-action: manipulation`, safe-area padding (`env(safe-area-inset-top/bottom)`), `viewportFit: "cover"`, and `devIndicators: false`.

---

## 4. Backend & Database (Supabase PostgreSQL)

There is **no custom Node/Express API server** — the app uses **Supabase** directly from the authenticated client, protected by PostgreSQL **Row-Level Security (RLS)** on every table and storage object.

### Tables (`supabase/schema.sql`, idempotent)
1. **`categories`** — Hardware lookup categories seeded with 8 defaults (`CCTV & Security`, `Networking`, `Computers & Laptops`, `Printers & Scanners`, `UPS & Power`, `Software & Licenses`, `Cabling & Accessories`, `Other`).
2. **`team_members`** — Quick-pick installer names (retained in schema for hardware suggestions and JSON backups; management UI removed from Settings).
3. **`clients`** — Client companies with contact details, address, city, notes, and `created_by_email`. (`gstin` column kept in DB and preserved silently on edit, but hidden from all UI forms, details, search, and print views.)
4. **`hardware_entries`** — Hardware records linked to `clients` (`ON DELETE CASCADE`) and `categories` (`ON DELETE SET NULL`), storing item details, quantity (`1..100000`), brand, model, newline-separated `serial_numbers`, `installed_date`, `warranty_expiry`, `status` (default `'active'`), `installed_by`, `invoice_number`, `amount_inr` (`numeric(12,2)`), and `notes`.
5. **`hardware_attachments`** — Metadata for uploaded photos and PDFs linked to `hardware_entries` (`ON DELETE CASCADE`), enforcing `file_size <= 10485760` (10 MB) and unique `file_path`.

### Indexes & Triggers
- **Indexes:** `idx_clients_name_lower`, `idx_clients_updated_at`, `idx_hardware_client_id`, `idx_hardware_category_id`, `idx_hardware_installed_date`, partial index `idx_hardware_warranty_expiry`, `idx_hardware_status`, and `idx_attachments_hardware_id`.
- **Automatic Triggers:**
  - `trg_clients_updated_at` / `trg_hardware_updated_at` — automatically refresh `updated_at`.
  - `trg_hardware_touch_client` — keeps the parent client's `updated_at` fresh whenever hardware is added, updated, moved, or deleted.

### Row-Level Security (RLS)
- RLS is **enabled on all 5 tables** and on `storage.objects`.
- Policy grants `FOR ALL TO authenticated USING (true) WITH CHECK (true)` — every signed-in Orbis Infosys employee has identical full access, and unauthenticated users have **zero access**.

---

## 5. Private File Storage Architecture

- **Bucket:** `hardware-files` (`public = false` — strictly private).
- **Allowed MIME types:** `image/jpeg`, `image/png`, `image/webp`, `application/pdf`.
- **File size limit:** `10 MB` (`10,485,760` bytes), enforced both client-side (`validateUploadFile` in `src/lib/validators.ts`) and database/bucket-side.
- **Storage path format:** `{hardware_id}/{timestamp}-{8-char-uuid}-{sanitized-filename}`.
- **Signed URLs:** Generated via `createSignedUrls(paths, 3600)` (1-hour expiry) in `src/lib/data.ts` so private attachments never have public URLs.
- **Consistency & Cleanup:**
  - If uploading succeeds but inserting into `hardware_attachments` fails, the uploaded file is automatically removed from storage (prevents orphan files).
  - Deleting an attachment, hardware entry, or client deletes its database rows **and** cleans up all associated storage objects (`deleteSingleAttachment`, `deleteHardwareWithFiles`, `deleteClientWithFiles`).

---

## 6. Mobile App (PWA) Architecture

- **App Name:** `Orbis Infosys` (`short_name` in `src/app/manifest.ts`, `applicationName` & `appleWebApp.title` in `src/app/layout.tsx`).
- **Display Mode:** `standalone`, `orientation: "portrait"`, `id: "/"`, `scope: "/"`, `start_url: "/"`, `background_color: "#F2F6F7"`, `theme_color: "#F2F6F7"`.
- **App Icons (derived from official Orbis globe-and-arc emblem):**
  - `public/icon-192.png` (`192×192` PNG)
  - `public/icon-512.png` (`512×512` PNG, also `maskable`)
  - `public/apple-touch-icon.png` (`180×180` PNG)
- **Android Long-Press Shortcuts (in `manifest.ts`):** **Add Hardware** (`/hardware/new`), **Calendar** (`/calendar`), **Clients** (`/clients`), **Hardware** (`/hardware`). *(iOS Safari does not render manifest shortcuts.)*
- **Service Worker (`public/sw.js`, cache `orbis-static-v2`):**
  - Precaches `/offline`, `/orbis-logo.png`, `/icon-192.png`, `/icon-512.png`, `/apple-touch-icon.png`, and `/wasm/zxing_reader.wasm`.
  - Uses **network-first → `/offline`** for navigations and **cache-first** for static chunks/WASM/images.
  - Never caches Supabase API calls, cross-origin requests, non-`GET` requests, `/auth/*`, `/_next/data/*`, or `/sw.js`.
  - Registered production-only via `ServiceWorkerRegister.tsx` (`updateViaCache: "none"`, updates checked on `visibilitychange`).
  - `next.config.ts` serves `/sw.js` with `Cache-Control: no-cache, no-store, must-revalidate` and `Service-Worker-Allowed: /`.
- **Install UI (`InstallAppCard.tsx` in Settings → Mobile App):**
  - Android / Desktop Chrome: native `beforeinstallprompt` **Install App** button.
  - iPhone / iPad Safari: 2-step **Share → Add to Home Screen** guide.
  - Standalone launched: shows *"Installed on this device."*

---

## 7. Serial Number Scanning Engine & Problems Solved

Serial number accuracy is critical for warranty claims and hardware tracking — **a wrong serial saved silently is worse than asking the user to confirm**.

### Evolution
1. **PaddleOCR (`@paddleocr/paddleocr-js`)** → too heavy for mobile browsers and left users stuck at *"Scanning..."*.
2. **Tesseract.js (`7.0.0`) live OCR-only** → lighter and faster via a reused Web Worker, but live video frames blinked results briefly and plain OCR risked misreading stickers.
3. **Final Hybrid Engine (`zxing-wasm` + `Tesseract.js` + strict filtering)** → decodes all codes on the box in memory, filters out non-serial codes, matches printed `S/N` labels when needed, uses high-res two-pass photo OCR as fallback, blocks duplicates, and **never guesses**.

### Problems Encountered & Exact Fixes
| Problem | Solution |
| --- | --- |
| Heavy OCR bundle getting stuck | Switched to single reused `tesseract.js` Web Worker (`src/lib/ocr-client.ts`) with progress updates, `35s` photo timeout (`10s` live), and auto-reset on stall. |
| Dictionary autocorrect mangling serials | Disabled English DAWG dictionaries (`load_system_dawg: "0"`, `load_freq_dawg: "0"`) and restricted serial OCR to `ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:/._ `. |
| Blurry video frames hurting OCR accuracy | Replaced **Read Text (OCR)** button with **Take Photo** (`capture="environment"`), sending full-resolution rear-camera photos into `processFileScan` with `highAccuracy: true` (`1800px`). |
| Aggressive binarization losing faint/shadowed text | Upgraded to **two-pass OCR**: Pass 1 uses `PSM.AUTO` + contrast-stretched grayscale (handles shadows & two-column labels); Pass 2 runs `PSM.SPARSE_TEXT` + Otsu binarization only when no labeled `S/N` is found or confidence `< 72`, merging labeled lines. |
| Boxes with 3–6 codes causing wrong serial picks | `zxing-wasm` (`maxNumberOfSymbols: 24`, `tryHarder`, `tryRotate`, `tryInvert`, `tryDownscale`) reads `Code128`, `Code39`, `Code93`, `ITF`, `DataMatrix`, `QRCode`, plus `EAN13`/`EAN8`/`UPCA`/`UPCE` strictly for exclusion. |
| Non-serial numbers sneaking into OCR fallback | `filterOcrSerialCandidates` excludes MAC addresses, Luhn-valid 15-digit IMEIs, GTIN/EAN/UPC digits, `P/N`/`SKU`/`MPN` lines, `Model:` lines, OEM model prefixes, `knownModel`, dates, and stop-words. |
| Look-alike ambiguity (`0`/`O`, `1`/`I`/`L`, `5`/`S`, `8`/`B`, `2`/`Z`) | Checks look-alike-folded matches **before** auto-selecting; if 2+ barcodes could match, forces manual **Pick** instead of guessing. |
| Live scan blinking numbers for a millisecond | Live loop locks cleanly onto a **Review / Pick / Confirm** step with `AudioContext` beep and haptic vibration (`70ms` success, `[70, 50, 70]` error). |
| Duplicate serials & weak-signal save failures | Checks form + live Supabase `hardware_entries.serial_numbers` (case-insensitive) and shows **`"Already scanned"`**. On save error, keeps the value on screen with **`Retry Save`**. |
| Misleading `"Point at barcode label"` wording | Updated scanner prompts and hints to refer to **serial number / S/N label**. |
| Privacy & image bloat | All scanning runs strictly inside browser memory (`ObjectURL`s revoked on cleanup) — zero scanner images are stored or uploaded. |

### Selection Rules
- **Priority 1:** Label inside code (`S/N`, `Serial No`, `Service Tag`, GS1 AI `(21)` HRI or raw FNC1 `]C1`/`]d2`/`]Q3`/`]e0`, JSON QR `{"SN":"..."}`, URL `?sn=`).
- **Priority 2:** OCR printed text next to `S/N`, `Serial No`, `Serial Number`, `Sr. No.`, `Service Tag`, or `S/T` (including next-line value) matched against decoded non-excluded codes.
- **Auto-fill rule:** Only when **exactly 1 candidate** is confirmed with no look-alike clash. Otherwise displays clickable candidates.
- **Validation:** `5` to `30` characters containing letters, digits, hyphens (`-`), and slashes (`/`).

---

## 8. Core Concepts & Engineering Patterns Used

- **App Router & Static/Dynamic Hybrid Rendering:** Static prerendered shells (`○`) for instant loads; dynamic routes (`ƒ`) for detail/print pages.
- **SWR-Style Client Cache (`PortalProvider`):** Keeps normalized `clients`, `hardware`, `categories`, and `teamMembers` in React Context (`STALE_MS = 20_000`) with request deduplication (`inFlightRef`) for instant tab switching.
- **Optimistic/Local Cookie-Only Auth Proxy (`src/proxy.ts`):** Zero blocking network hops per tap while Postgres RLS enforces true authorization on every query.
- **Client-Side WebAssembly & Web Workers:** Self-hosted WASM barcode decoding + off-main-thread OCR keeps the UI responsive and runs completely free on-device.
- **Image Processing in Canvas:** Grayscale conversion, 2nd–98th percentile contrast stretching, auto-inversion for dark stickers, and Otsu thresholding.
- **Check-Digit & Format Validation:** Mod-10 **GTIN** check digits (EAN/UPC), **Luhn** algorithm (IMEI), **GS1 AI `(21)`** parser, and **Zod** form/file schemas.
- **Local-Timezone Date Arithmetic:** `toLocalIsoDate` and `shiftIsoDate` handle pure `YYYY-MM-DD` dates vs UTC timestamps without off-by-one IST midnight bugs.
- **Safe CSV Export:** `escapeCsvCell` neutralizes Excel formula injection (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Hydration-Safe Browser Detection:** `useSyncExternalStore` in `InstallAppCard.tsx` avoids cascading effect renders and SSR hydration mismatches.
- **Stacked-Modal Keyboard Safety:** `HardwareFormModal` checks open `[role="dialog"][aria-modal="true"]` count before handling `Escape`, so closing `SerialScannerModal` or `ClientFormModal` never closes the outer hardware form.
- **PWA Cache Versioning:** Bumping `CACHE_NAME` (`orbis-static-v1` → `orbis-static-v2`) automatically purges stale icons/assets on clients.

---

## 9. Project Folder Structure

```text
Orbis Infosys/
├── next.config.ts                # devIndicators: false, unoptimized images, /sw.js headers
├── package.json                  # Scripts & pinned dependencies
├── vercel.json                   # Region pinned to bom1 (Mumbai)
├── supabase/
│   └── schema.sql                # Full idempotent Postgres schema, triggers, RLS, storage bucket
├── public/
│   ├── orbis-logo.png            # Official trimmed transparent brand logo (433×133)
│   ├── icon-192.png              # PWA icon (192×192)
│   ├── icon-512.png              # PWA & maskable icon (512×512)
│   ├── apple-touch-icon.png      # iOS Home Screen icon (180×180)
│   ├── sw.js                     # Service worker (orbis-static-v2)
│   └── wasm/
│       └── zxing_reader.wasm     # Self-hosted barcode decoder binary (958 KB)
└── src/
    ├── proxy.ts                  # Route matcher excluding static, sw.js, manifest, .wasm
    ├── app/
    │   ├── layout.tsx            # Metadata, Apple PWA config, viewport, ServiceWorkerRegister
    │   ├── globals.css           # Tailwind v4, light-theme tokens, print rules
    │   ├── manifest.ts           # Web App Manifest + Android shortcuts
    │   ├── offline/page.tsx      # Public offline fallback screen
    │   ├── login/page.tsx        # Team sign-in screen
    │   ├── setup/page.tsx        # Missing env-var setup guard
    │   ├── auth/callback/        # Supabase auth callback handler
    │   └── (portal)/
    │       ├── page.tsx          # Home Dashboard (frosted glass bento)
    │       ├── clients/          # Directory, [id] detail, [id]/print summary
    │       ├── hardware/         # Directory, new form, [id] detail, [id]/edit form
    │       ├── calendar/page.tsx # Date-based Client & Hardware filter tab
    │       └── settings/page.tsx # Categories, dated Backup, Mobile App install, Account
    ├── components/               # AppShell, BrandLogo, DateFilterPicker, CalendarFilterClient,
    │                             # AllHardwareClient, HardwareForm, HardwareFormModal,
    │                             # HardwareDetailClient, ClientsDirectoryClient, ClientFormModal,
    │                             # ClientDetailClient, AttachmentGallery, SerialScannerModal,
    │                             # OcrScannerCard, SettingsClient, InstallAppCard,
    │                             # ServiceWorkerRegister, PullToRefresh, GlobalSearch,
    │                             # ConfirmDialog, WarrantyBadge, PageHeader, EmptyState, Toast
    └── lib/
        ├── portal-store.tsx      # SWR React Context store
        ├── barcode-reader.ts     # zxing-wasm loader & multi-symbol reader
        ├── serial-selection.ts   # Strict exclusion, GS1/label parser, look-alike safety, OCR filter
        ├── ocr-client.ts         # Reused Tesseract.js Web Worker + two-pass preprocessing
        ├── ocr-parser.ts         # Bill/label metadata extraction
        ├── format.ts             # Local dates, INR, file size, warranty state, CSV escaping
        ├── validators.ts         # Zod schemas & 10 MB / MIME upload validation
        ├── data.ts               # Storage uploads, signed URLs, cascade deletes
        ├── constants.ts          # Limits, accepted types, warranty window (60 days)
        ├── types.ts              # Shared TypeScript interfaces
        ├── env.ts                # Supabase URL & key resolver
        ├── utils.ts              # className merge, download helper, readable errors
        ├── supabase/             # browser client & cookie-only proxy helper
        └── *.test.ts             # Vitest unit test suites (44 tests)
```

---

## 10. Local Setup Guide

### 1. Create Free Supabase Project
1. Sign in at [supabase.com](https://supabase.com) and create a project in **Mumbai (`ap-south-1`)**.
2. Open **SQL Editor → New query**, paste the full contents of [`supabase/schema.sql`](./supabase/schema.sql), and click **Run**.
3. Open **Authentication → Users → Add User**, create accounts for each team member (enable **Auto Confirm User**).
4. Open **Authentication → Sign In / Providers → Email** and disable **Allow new users to sign up**.
5. Open **Connect → Framework (Next.js)** and copy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also works)*

### 2. Run Locally
```bash
npm install
cp .env.example .env.local
# Paste your two Supabase keys into .env.local
npm run dev
```
Open `http://localhost:3000` and sign in.

---

## 11. Deployment Workflow (GitHub → Vercel)

1. Push code to `main` on GitHub (`mehtarushil45/OrbisInfosys`).
2. Vercel (Hobby Free Tier) automatically detects the push, builds with Turbopack in region **`bom1` (Mumbai)**, and deploys over **HTTPS** to `https://orbis-infosys.vercel.app`.
3. Required Vercel **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Installed PWAs automatically check for an updated service worker whenever the app returns to the foreground. *(If an old home-screen icon or label stays cached on an already-installed phone, remove the shortcut and re-add it from **Settings → Mobile App**.)*

---

## 12. Testing & Verification

```bash
npm run test                         # Vitest unit tests (4 files, 44 tests passing)
npm run typecheck                    # tsc --noEmit (0 errors)
npx eslint . --max-warnings=0        # ESLint strict check (0 errors, 0 warnings)
npm run build                        # Production Next.js Turbopack build
```

**Unit Test Coverage (`44` tests):**
- `src/lib/serial-selection.test.ts` (**14 tests**) — exclusions, GTIN check digit inside Code128/ITF, `S/N`/Service Tag/GS1 AI `(21)`/JSON QR/`?sn=`, multiple labeled pick, no-guess unlabeled rule, OCR match & look-alike ambiguity, `5–30` char validation, multiline case-insensitive duplicate detection, and `filterOcrSerialCandidates`.
- `src/lib/format.test.ts` (**16 tests**) — local date parsing, `toLocalIsoDate`, `shiftIsoDate`, warranty expiry states, INR formatting, file size, filename sanitization, `tel:` links, CSV formula-injection neutralization.
- `src/lib/ocr-parser.test.ts` (**8 tests**) — brand/model/category/amount/date/GSTIN extraction from labels and bills.
- `src/lib/validators.test.ts` (**6 tests**) — Zod validation for clients, hardware, categories, and file upload limits.

---

## 13. Security, Free-Tier Limits & Operational Notes

- **Never commit secrets:** Keep `.env.local` out of GitHub. Never expose Supabase **Secret keys** (`sb_secret_...`) in frontend code or prompts.
- **No passwords in Notes:** Do not store plaintext DVR, Wi-Fi, or camera passwords in hardware notes — record device location, rack label, or IP/port instead.
- **HTTPS required for live camera:** Live camera preview works on `https://orbis-infosys.vercel.app` and `http://localhost:3000` (not plain `http://192.168.x.x`). **Take Photo**, **Pick Photo**, and **Type Manually** work regardless of browser camera permissions.
- **Supabase Free Tier pause rule:** Projects pause after **7 days of zero activity**; restore in one click from the Supabase dashboard with no data loss.
- **Free Tier capacity:** `500 MB` database + `1 GB` private file storage.
- **Recommended backup habit:** Download a **Full Backup (JSON)** or date-filtered CSV from **Settings → Backup** regularly.
