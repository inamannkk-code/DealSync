# CallSync CRM — Deployment & Production Guide

## 1. Mandatory Environment Variables

Generate cryptographically strong secrets before launching in production:

```bash
DATABASE_URL="postgresql://user:password@host:5432/callsync?sslmode=require"
CALLSYNC_ENCRYPTION_KEY="<64-hex-chars via: openssl rand -hex 32>"
CALLSYNC_SESSION_SECRET="<64-hex-chars via: openssl rand -hex 32>"
CALLSYNC_REQUIRE_AUTH="true"
OLLAMA_URL="http://127.0.0.1:11434"
OLLAMA_MODEL="qwen2.5:7b"
WHISPER_ENDPOINT="http://127.0.0.1:8000/transcribe"
```

---

## 2. Switching from SQLite (Dev) to PostgreSQL (Production)

All Prisma enum-like columns are already stored as portable `String` types validated with Zod.

1. Update `prisma/schema.prisma`:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
2. Set `DATABASE_URL` in your production environment.
3. Generate & run migrations:
   ```bash
   npx prisma generate
   npx prisma migrate dev --name init_postgres   # or `npx prisma migrate deploy` in CI
   ```
4. Seed initial admin user (change password immediately after first login):
   ```bash
   npx tsx prisma/seed.ts
   ```

---

## 3. Running Free Local AI (Faster-Whisper + Ollama)

1. **Ollama**:
   ```bash
   ollama serve
   ollama pull qwen2.5:7b   # or llama3.1:8b
   ```
2. **Faster-Whisper HTTP Microservice** (example endpoint contract):
   - `GET /health` → `200 OK`
   - `POST /transcribe` (`multipart/form-data`, field `file`) → returns:
     ```json
     {
       "text": "full transcript...",
       "language": "hi",
       "segments": [{ "speaker": "CUSTOMER", "text": "...", "start": 0.5, "end": 4.2 }]
     }
     ```
   - Alternatively set **Whisper Mode** to `CLI` inside `/settings?tab=ai` if `faster-whisper` is installed on the server host.
3. Switch **AI Engine Mode** to `Local Server (Whisper + Ollama)` and click **Test Connection**.

---

## 4. Security Checklist

- Serve exclusively over **HTTPS** behind Nginx / Caddy / Cloudflare (required for `Secure` session cookies and Android API calls).
- Enable **Encrypt newly uploaded audio files (AES-256-GCM)** in Settings once `CALLSYNC_ENCRYPTION_KEY` is configured.
- Rotate `CALLSYNC_ENCRYPTION_KEY` only with a re-encryption script (decrypt existing GSTINs/audio with old key, re-encrypt with new key).
- For horizontal scaling, migrate `src/lib/rate-limit.ts` to Redis and `src/lib/storage.ts` to S3 / GCS / Cloudflare R2.
- Schedule daily database backups (`pg_dump` for PostgreSQL or `POST /api/v1/backups` for SQLite) and replicate backups off-host.
- Enforce local telecom & privacy recording-consent rules (keep `requireConsent = true`).
