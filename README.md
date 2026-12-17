# DropRoom

Instant, no-login file and text-snippet sharing web application for cross-device transfers (`PC ↔ Mobile`) powered by **Google Drive API v3** and **Next.js App Router**.

## Features

- **Zero End-User Login:** Create a room in 1 click, share a 6-character code, URL, or QR Code, and drop files/text immediately without logging into personal accounts on shared PCs.
- **Google Drive API v3 Backend:** Uploaded files (up to 50MB per file) are streamed server-side into your designated Google Drive folder and proxied for direct download without requiring Google permissions.
- **Public Room (`/room/public`):** Quick shared room with an emerald `PUBLIC` badge and amber privacy warning banner.
- **Auto-Expiry at `00:00 Asia/Bangkok (UTC+7)`:** Room feeds automatically reset every midnight UTC+7 via date-partitioned Redis TTLs and an optional Vercel Cron (`/api/cron/cleanup`), while original files remain safely archived in Google Drive.
- **Dark Cyber-Glass UI + Bilingual (`TH | EN`):** Built with `Outfit` + `Noto Sans Thai`, full-page drag-and-drop overlay, Grid/List view switcher, 3-second smart polling with a `Connected` indicator, and a downloadable PNG QR Card generator.

---

## Setup Instructions

### 1. Enable Google Drive API & Create Credentials

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Create a new project (or select an existing one).
3. Navigate to **APIs & Services → Library**, search for **Google Drive API**, and click **Enable**.
4. **Option A — Service Account (Recommended):**
   - Go to **APIs & Services → Credentials → Create Credentials → Service Account**.
   - Create the service account, open it, go to the **Keys** tab → **Add Key → Create new key → JSON**.
   - Copy `client_email` to `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `private_key` to `GOOGLE_PRIVATE_KEY` (keep `\n` escaped in `.env`).
   - Open Google Drive, create a target folder (e.g. `DropRoom Uploads`), copy its folder ID from the URL (`https://drive.google.com/drive/folders/<FOLDER_ID>`), and **Share** that folder with the `client_email` as **Editor**.
5. **Option B — OAuth2 Refresh Token (Personal Google Drive):**
   - If your organization or personal Drive restricts Service Account storage quota, configure `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`, and `GOOGLE_DRIVE_FOLDER_ID` instead.

### 2. Configure Fast Datastore (Supabase or Upstash Redis)

#### Option A: Supabase (Recommended)
1. Open your project in [Supabase Dashboard](https://supabase.com/dashboard).
2. Go to **SQL Editor** → paste the contents of `supabase/schema.sql` → click **Run**.
3. Go to **Project Settings → API** and copy:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY`

#### Option B: Upstash Redis / Vercel KV
1. Create a free Redis database on [Upstash](https://upstash.com/) or via Vercel Marketplace.
2. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` into `.env`.

> **Local Dev Fallback:** If Google Drive or Supabase/Redis env vars are omitted locally, DropRoom automatically falls back to `.droproom-local-store.json` and `.droproom-local-uploads/` so you can test the full UI immediately.

### 3. Run Locally

```bash
cp .env.example .env
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### 4. Deploy to Vercel

1. Push this repository to GitHub/GitLab/Bitbucket and import it in [Vercel](https://vercel.com/).
2. Add all environment variables from `.env.example` in **Project Settings → Environment Variables**.
3. `vercel.json` is pre-configured with a daily cron job (`0 17 * * *` UTC = `00:00 UTC+7`) hitting `/api/cron/cleanup`. Add `CRON_SECRET` in Vercel Environment Variables to secure the cron endpoint.
