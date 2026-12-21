# CallSync CRM — REST API Documentation (`v1`)

All primary endpoints are versioned under `/api/v1/`. Unversioned convenience aliases (`/api/calls/*`, `/api/leads/*`, `/api/quotes/*`, `/api/tasks/*`, `/api/settings/*`) mirror `v1`.

## Authentication

### Web App (Session Cookie)
- `POST /api/v1/auth/login` — Body: `{ email, password }`. Sets `HttpOnly; SameSite=Lax` cookie `callsync_session`.
- `POST /api/v1/auth/logout` — Revokes DB session and clears cookie.
- `GET /api/v1/auth/me` — Returns current authenticated user and resolved RBAC permissions.
- `POST /api/v1/auth/accept-invite` — Body: `{ token, name, password, phone? }`.

### Android App / External Clients
Pass **either**:
- `x-api-key: cs_dev_...` (per-device token created in `/settings?tab=devices`, revocable anytime)
- `x-api-key: cs_live_...` (global workspace API key)
- `Authorization: Bearer <token>`

---

## Calls & Audio Pipeline

### `POST /api/v1/calls/upload`
Uploads a call recording (`multipart/form-data`) from the browser or Android offline sync queue.

| Field / Header | Type | Notes |
| :--- | :--- | :--- |
| `x-api-key` (header) | string | Device token or global API key |
| `Idempotency-Key` (header or form) | string | **Recommended for Android retries.** Duplicate keys return HTTP `200` with `{ duplicate: true, call }` instead of creating duplicates. |
| `file` | File | `.m4a`, `.mp3`, `.wav`, `.amr`, `.ogg`, `.webm` (max 25 MB). Duplicate SHA-256 hashes return HTTP `409`. |
| `phone_number` | string | Required. Automatically normalized (e.g., `+91 98112 45678` → `9811245678`). |
| `direction` | enum | `INBOUND` \| `OUTBOUND` \| `MISSED` |
| `duration_sec` | integer | Seconds. Calls below `minCallDurationSec` (default `15s`) are saved as `IGNORED`. |
| `sim_slot` | integer | `1`–`4` (multi-SIM support) |
| `recording_consent` | boolean | Enforced when workspace `requireConsent` is enabled |
| `timestamp` | ISO-8601 | Optional original call timestamp |

**Response (`201 Created`):**
```json
{
  "call": { "id": "clx...", "status": "QUEUED", "audioUrl": "/api/audio/<uuid>.wav" },
  "belowMinDuration": false,
  "minCallDurationSec": 15
}
```

### `POST /api/v1/calls/:id/process`
Looks up existing customer history & past orders for prompt injection, then runs the active AI engine (`LOCAL` Faster-Whisper + Ollama, or explicitly isolated `DEMO_MOCK`).
- If `LOCAL` mode fails, returns HTTP `502` and persists `status: "FAILED"` with `aiError` so the user can retry or fill manually. **Never silently returns mock data.**

### `GET /api/v1/calls?filter=all|needs_review|quotations|orders|missed|personal&q=...`
Returns Live Feed rows, 3 KPI metrics (`todaysCalls`, `pendingReview`, `draftedValue`), `overdueTasks`, and `aiMode`.

### `GET /api/v1/calls/:id`
Returns full call record, line items, transcript segments, field confidence scores, decrypted GSTIN, and customer intelligence insights.

### `PATCH /api/v1/calls/:id/approve`
Transactional CRM sync:
1. Upserts `Lead` by normalized phone (no duplicates).
2. Replaces `LineItem[]` with human-verified prices, quantities, and `priceType`.
3. Recomputes `subtotalAmount`, `taxAmount`, and `totalAmount` strictly server-side.
4. Creates/updates `QuotationOrOrder` (unique per `callRecordId`).
5. Creates `FollowUpTask` if `followUpPromise` is set.
6. Diffs AI outputs vs human edits into `CorrectionLog`.
7. Writes `AuditLog` and marks call `SYNCED`.

### `PATCH /api/v1/calls/:id/ignore`
Body: `{ isPersonal?: boolean }`. Marks call `IGNORED` and optionally flags it as `PERSONAL`.

### `GET /api/audio/:filename`
Authenticated audio stream supporting HTTP `Range` (`206 Partial Content`) seeking and transparent AES-256-GCM decryption when `audioEncrypted = true`.

---

## Leads & Customer Intelligence

### `GET /api/v1/leads?phone=+919811245678`
AI context lookup endpoint. Returns existing customer profile, past orders, negotiated price hints, repeat-order metadata, upsell suggestions, and open tasks.

### `GET /api/v1/leads?q=...&repeatOnly=true`
Searchable customer directory.

### `GET /api/v1/leads/:id` & `PATCH /api/v1/leads/:id`
Full timeline (calls, recordings, quotes/orders, tasks) and inline updates (notes, pipeline stage, GSTIN).

---

## Quotes, Orders & Tasks

- `GET /api/v1/quotes?status=DRAFT|SENT|APPROVED|ALL&q=...`
- `GET /api/v1/quotes/:id` — Includes company invoice details for `/quotes/:id/print`.
- `PATCH /api/v1/quotes/:id` — Transitions status (`SENT`, `APPROVED`, `COMPLETED`, `LOST`) and syncs Lead pipeline stage.
- `GET /api/v1/tasks?filter=open|overdue|all`
- `PATCH /api/v1/tasks/:id` — `{ completed: true|false }`

---

## Analytics, Team, Devices, Backups & Settings

- `GET /api/v1/analytics?range=today|7d|30d|all|custom&from=YYYY-MM-DD&to=YYYY-MM-DD`
- `GET /api/v1/team` & `PATCH /api/v1/team` (Admin only for mutations)
- `POST /api/v1/team/invite` — Generates single-use invite token (Admin only)
- `GET /api/v1/devices` & `POST /api/v1/devices` — Multi-device registration (token shown once, stored as SHA-256)
- `POST /api/v1/devices/:id/revoke` — Immediate token revocation
- `GET /api/v1/backups`, `POST /api/v1/backups`, `POST /api/v1/backups/:id/restore`
- `GET /api/v1/audit` — Security audit log + AI correction log
- `GET /api/v1/settings`, `PATCH /api/v1/settings`, `POST /api/v1/settings/test-ai`

---

## Android Offline Queue Pattern

1. Generate a UUID per call recording on device (`Idempotency-Key`).
2. Store recording metadata + consent flag in local Room DB queue.
3. Upload via Android `WorkManager` with exponential backoff (`NetworkType.CONNECTED`).
4. Treat HTTP `201` (created), `200 { duplicate: true }`, and `409` (duplicate audio hash) as safely synced and clear from local queue.
5. Call `POST /api/v1/calls/:id/process` if immediate extraction is desired (or let a server cron poll `status=QUEUED`).
