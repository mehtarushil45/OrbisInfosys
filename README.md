# Orbis Infosys — Internal Hardware Tracker

A simple, fast, mobile-friendly internal web application for the **Orbis Infosys** team (`< 10` members, no RBAC). Every logged-in member has equal full access to record client companies, log supplied hardware (CCTV, networking, computers, printers, UPS, cabling, software), attach installation photos & invoice PDFs, search across all records, print client summaries, and export backups.

- **Cost to run:** ₹0 / month (Next.js on Vercel Free Tier + Supabase Free Tier)
- **Theme:** Clean light theme (white & black) with Orbis Infosys brand mark
- **Real production app:** Zero fake/demo data auto-loaded

---

## Pages

1. **Dashboard (`/`)** — Quick search across companies/hardware/serial numbers, summary counts, `+ Add Client`, `+ Add Hardware`, and recent additions.
2. **Clients (`/clients`)** — Directory of client companies with search, sort, tap-to-call phone numbers, record counts, and `+ Add Item` shortcuts.
3. **Client Detail (`/clients/[id]`)** — Full hardware history for that company, category filters, `+ Add Hardware to [Client]`, edit/delete client, and printable letterhead summary (`/clients/[id]/print`).
4. **All Hardware (`/hardware`)** — Search & filter across every client by category, warranty status (`Expiring in 60 days`, `Expired`, `Under Warranty`), status, and technician.
5. **Hardware Detail (`/hardware/[id]`)** — Full specifications, copyable serial numbers, photo gallery with lightbox, PDF downloads, upload more files, Duplicate, Edit, and Delete.
6. **Settings & Backup (`/settings`)** — Team member quick-pick names, hardware categories, company profile, and one-click CSV/JSON backups.

---

## Free Setup Guide (10 Minutes)

### Step 1: Create a Free Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and create a free account.
2. Click **New Project**, choose a nearby region (e.g., **Mumbai / ap-south-1**), set a strong database password, and create the project.
3. Open **SQL Editor → New query**.
4. Copy the entire contents of [`supabase/schema.sql`](./supabase/schema.sql), paste it into the editor, and click **Run**.
   - This creates all tables, indexes, automatic timestamps, private file storage (`hardware-files`), security policies (authenticated team = full access, outsiders = blocked), and default hardware categories.

### Step 2: Add Team Member Logins
1. In Supabase, open **Authentication → Users → Add User → Create new user**.
2. Add an email and password for each team member (enable **Auto Confirm User** so they can sign in immediately without waiting for email verification).
3. Also under **Authentication → Sign In / Providers → Email**, disable **Allow new users to sign up** so strangers cannot register themselves.

### Step 3: Copy API Keys
1. In Supabase, click **Connect → Framework (Next.js)** and open the **`.env.local`** tab.
2. Copy:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY` also works)*

### Step 4: Run Locally
```bash
npm install
cp .env.example .env.local
```
Edit `.env.local` with your two Supabase values, then run:
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) and sign in with the user you created in Step 2.

---

## Deploy Free to Vercel (Live URL for Phones & Office PCs)

1. Push this project folder to a **private GitHub repository**.
2. Go to [https://vercel.com](https://vercel.com) (Hobby Free plan) → **Add New Project** → import the repo.
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
4. Click **Deploy**.
5. Share the live `https://...vercel.app` URL with the Orbis Infosys team. They can also tap **"Add to Home Screen"** on Android/iPhone to open it like a mobile app!

---

## Helpful Notes

- **Supabase Free Tier pause rule:** Free Supabase projects automatically pause after **7 days of inactivity**. If the team hasn't opened the site for a week and login fails, open the Supabase dashboard and click **Restore project** (no data is lost).
- **Free storage limits:** `500 MB` database + `1 GB` file storage (plenty for thousands of records and site photos).
- **Security reminder:** Do not store plaintext DVR/Wi-Fi passwords inside the Notes field—record device location, rack label, or IP/port instead.
- **Smart Scan (Barcode + PaddleOCR PP-OCRv6):** On **Add / Edit Hardware**, employees can tap **Take Photo**, **Pick Photo**, or **Live Barcode / QR Scanner**.
  - Barcodes/QR codes are decoded locally with exact checksum accuracy (native `BarcodeDetector` + `@zxing/browser`).
  - Printed text is read on-device with **PaddleOCR PP-OCRv6 Tiny (~6 MB, cached after first scan)** and an optional one-tap **High-Accuracy PP-OCRv6 Small (~31 MB)** retry.
  - **Mobile camera note:** Live camera streaming requires **HTTPS** (works automatically on Vercel's `https://...vercel.app` URL and on `http://localhost:3000`, not on plain `http://192.168.x.x` LAN URLs). **Take Photo** works everywhere.
- **Regular backups:** Visit **Settings & Backup** monthly and click **Full Backup (JSON)** or **All Hardware (CSV)** for extra peace of mind.

---

## Verification Commands

```bash
npm run test       # Run unit tests (formatting, warranty logic, validators)
npm run typecheck  # TypeScript strict check
npm run lint       # ESLint check
npm run build      # Production Next.js build
```
