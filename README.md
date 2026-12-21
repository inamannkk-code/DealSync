# CallSync CRM

Ultra-minimal, Uber-inspired **B2B Sales Intelligence & Call-to-CRM** web platform built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS v4**, and **Prisma ORM v6** (SQLite for local dev, PostgreSQL-ready for production).

---

## Features Implemented

- **Live Feed (`/`)**: 3 top KPI tiles (`Today's Calls`, `Pending Review`, `Drafted Value ₹`), instant filter pills (`All`, `Needs Review`, `Quotations`, `Orders`, `Missed Leads`, `Personal`), and scannable call rows opening a **Slide-Over Call Detail Drawer**.
- **Slide-Over Call Detail Drawer**:
  - Compact `#141414` dark audio player with `1x / 1.5x / 2x` speed toggle and HTTP Range seeking.
  - **Customer Intelligence banner**: repeat buyer detection, *"same order as last time"* 1-click item loader, historical negotiated price hints, and complementary upsell suggestions.
  - Editable CRM card with field-level confidence badges, encrypted GSTIN storage, pipeline stage, personal/business toggle, and follow-up promise reminder.
  - Inline-editable **Line Items Table** differentiating `CUSTOMER_REQUESTED`, `NEGOTIATED`, `CONFIRMED`, and `QUOTED_BY_US` pricing with clickable `▶ MM:SS` audio jump chips.
  - Collapsible Hindi/English/Hinglish speaker transcript with highlighted quantities, products, and rates.
  - Human edits are automatically saved to `CorrectionLog` for future AI extraction improvement.
  - Sticky **Ignore Call**, **Copy WhatsApp Quote**, and **Approve & Push to CRM** actions.
- **Quotes & Orders (`/quotes`)**: Status tabs (`Drafts`, `Sent`, `Approved`, `All`), search, pipeline transitions, **Copy for WhatsApp**, and crisp GST-ready **Print / Export PDF** (`/quotes/[id]/print`).
- **Leads (`/leads`)**: Searchable directory with repeat-buyer filter and complete Lead Timeline (past calls + recordings, past orders labeled as *AI Context*, upsell insights, and interactive overdue follow-up tasks).
- **Test Upload & Settings (`/settings`)**:
  - Drag-and-drop **Manual Call Uploader** (`.m4a`, `.mp3`, `.wav`, `.amr`, consent verification, SIM slot, auto-duration detection, duplicate hash check).
  - **AI Engine Status Panel**: Strictly isolated `Demo Mock Mode` vs `Local Server (Faster-Whisper + Ollama)` with live connectivity probe. **Never** fabricates data when Local AI fails — marks calls `FAILED` with **Retry** & manual review.
  - **Business Analytics**: Daily / Weekly / Monthly / Custom date ranges, revenue, conversion rate, AOV, repeat order rate, call trend chart, employee performance, and customer purchase history.
  - **Team & Roles**: Secure scrypt + session cookie login (`/login`), Admin / Manager / Salesperson RBAC, and employee invitation link generator (`/invite/[token]`).
  - **Android Devices**: Multi-device & multi-SIM registration, hashed per-device tokens, instant revocation, global API key rotation, and copyable `curl` test snippet.
  - **Backups & Audit**: SHA-256 checksum-verified SQLite backup & restore, AI Correction Log viewer, and Security Audit Log.

---

## Quick Start (Local Development)

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment (or run `./setup-and-run.sh` / `setup-and-run.bat` to automate steps 1–4 automatically):**
   ```bash
   cp .env.example .env
   ```
   *(Prisma CLI reads `.env`; you can put `AI_PROVIDER=gemini` and `GEMINI_API_KEY` in either `.env` or `.env.local`.)*
   Generate strong secrets for `.env` (optional in local dev, **required** in production):
   ```bash
   openssl rand -hex 32 # paste into CALLSYNC_ENCRYPTION_KEY
   openssl rand -hex 32 # paste into CALLSYNC_SESSION_SECRET
   ```

3. **Initialize database & seed realistic Indian B2B data (+ playable WAV recordings):**
   ```bash
   npx prisma generate
   npx prisma db push
   npx tsx prisma/seed.ts
   ```

4. **Start the development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

### Local Demo Accounts (`/login`)
- **Admin:** `admin@callsync.in` / `CallSync@2026`
- **Manager:** `manager@callsync.in` / `Manager@2026`
- **Salesperson:** `sales@callsync.in` / `Sales@2026`

> Note: In local dev, `CALLSYNC_REQUIRE_AUTH="false"` allows immediate exploration without forcing a login wall. Set `CALLSYNC_REQUIRE_AUTH="true"` (enabled automatically in production builds) to strictly enforce authentication across all pages and APIs.

---

## Verification & Quality Scripts

```bash
npx tsc --noEmit   # Strict TypeScript check
npm run lint       # ESLint check
npm run build      # Production Next.js build
```

---

## External Infrastructure & Future Work

CallSync CRM runs end-to-end locally out of the box using SQLite and the explicitly labeled `DEMO_MOCK` engine. The following require external setup or future development when moving to production:

1. **Real Local AI (`LOCAL` mode)**: Install and run [Ollama](https://ollama.com) (`ollama pull qwen2.5:7b`) and a `faster-whisper` CLI or HTTP microservice (`POST /transcribe`), then switch **AI Engine Mode** to `Local Server` inside `/settings?tab=ai`.
2. **Production Database**: Switch `provider = "sqlite"` to `"postgresql"` in `prisma/schema.prisma` (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
3. **Email Delivery (SMTP)**: Employee invitations currently return a copyable `/invite/[token]` link. Wire an SMTP/Resend provider in `src/app/api/v1/team/invite/route.ts` to auto-send invite emails.
4. **Object Storage**: Replace local `storage/uploads/` with encrypted S3 / GCS / R2 signed-URL storage for multi-instance deployments.
5. **Android Companion App**: Build the native Android call-sync client targeting the versioned REST API documented in [docs/API.md](docs/API.md) (CallScreening/call-log listener, WorkManager offline upload queue, `Idempotency-Key`, dual-SIM slot capture, and explicit consent UX).
6. **Scheduled Automated Backups**: Trigger `POST /api/v1/backups` (SQLite) or `pg_dump` (PostgreSQL) via cron / systemd timer.

---

## Documentation
- [REST API Reference (Android & Web)](docs/API.md)
- [Production Deployment & PostgreSQL Migration](docs/DEPLOYMENT.md)
