# CallSync CRM — Native Android App

Production-grade **Kotlin + Jetpack Compose** companion app combining a **Zero-Accessibility 24/7 background call-recording sync engine** with a fast, Uber-inspired Mobile CRM for **Owner (Admin)**, **Manager**, and **Salesperson** roles.

---

## 1. Architecture Summary
- **UI:** Jetpack Compose + Material 3 (Light default + Dark Mode toggle) + Navigation Compose
- **DI & State:** Hilt + MVVM (`StateFlow` + `AndroidViewModel`)
- **Offline Storage:** Room DB (`queued_uploads`, `cached_calls`, `cached_leads`, `cached_quotes`, `cached_tasks`) + `EncryptedSharedPreferences`
- **Networking:** Retrofit 2 + OkHttp 4 (`AuthInterceptor` dynamically rewrites base server URL + injects `x-api-key` / Bearer token, `ProgressRequestBody` streams multipart uploads with live %)
- **Background Engine:** `CallSyncForegroundService` (`foregroundServiceType="dataSync"`), `TelephonyCallback` (API 31+) / `PhoneStateListener` (<31), `CallLogReader`, SAF `DocumentFile` `RecordingMatcher` (±10s match, 2s/5s/10s retry, SHA-256 dedupe), `WorkManager` (`CallUploadWorker` + 15-min `HeartbeatWorker`), `BootReceiver`, `QuickTagReceiver`
- **Audio Player:** AndroidX Media3 (`ExoPlayer`) with `1x / 1.5x / 2x` speed and tap-to-jump timestamp chips (`▶ 01:24`)

---

## 2. REST API Payload Specs (Connects to Web CRM)

| Endpoint | Method | Payload / Headers |
| :--- | :--- | :--- |
| `/api/v1/auth/login` | `POST` | JSON `{ "email": "...", "password": "..." }` → `{ ok, user: { id, email, name, role } }` |
| `/api/v1/devices/register` | `POST` | JSON `{ "name": "...", "deviceIdentifier": "...", "appVersion": "1.0.0" }` → `{ ok, deviceToken }` |
| `/api/v1/devices/heartbeat` | `POST` | Header `x-api-key: cs_dev_...` • JSON `{ "pendingQueueCount": 0, "appVersion": "1.0.0" }` |
| `/api/v1/calls/upload` | `POST` | Header `x-api-key`, `Idempotency-Key` • `multipart/form-data`: `file` (optional for `MISSED`), `phone_number`, `direction`, `duration_sec`, `sim_slot`, `timestamp`, `recording_consent` |
| `/api/v1/calls/:id/process` | `POST` | Triggers server-side AI extraction (Faster-Whisper + Ollama or Demo Mock) |
| `/api/v1/calls?filter=all` | `GET` | Returns calls + KPI metrics |
| `/api/v1/calls/:id/approve` | `PATCH` | JSON `{ firmName, contactName, billingName, deliveryAddress, intent, followUpPromise, documentType, taxRate, lineItems[] }` |
| `/api/v1/leads` | `GET` | Directory + `?phone=...` context lookup |
| `/api/v1/quotes?status=ALL` | `GET` | Quotes & orders list |
| `/api/v1/tasks?filter=all` | `GET` | Follow-up tasks |
| `/api/v1/analytics?range=all` | `GET` | Revenue, conversion, leaderboard |
| `/api/v1/devices` / `/:id/revoke` | `GET`/`POST` | Sync heartbeat status & remote revocation |

---

## 3. Build, Sideload & 4-Step OEM Battery Setup

### Build Debug APK
```bash
cd android
./gradlew assembleDebug testDebugUnitTest
```
Output APK: `android/app/build/outputs/apk/debug/app-debug.apk`

### Sideload on Android Device
```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```
*(Or copy `app-debug.apk` to the phone, allow "Install unknown apps", and tap to install.)*

### Complete the 4-Step Background Health Shield (Required on OEM ROMs)
1. **Phone & Call Log Access**: Tap **Allow Access** for `READ_PHONE_STATE`, `READ_CALL_LOG`, `READ_MEDIA_AUDIO` (or storage ≤12), and notifications.
2. **Call Recording Folder (SAF)**: Tap **Pick Folder** and select your dialer's recording folder:
   - **Samsung**: `/Recordings/Call`
   - **Xiaomi / Redmi / POCO**: `/MIUI/sound_recorder/call_rec`
   - **Oppo / OnePlus / Realme (ODialer)**: `/Music/Recordings/Call Recordings`
   - **Vivo / iQOO**: `/Recordings/Record/Call`
3. **Unrestricted Battery Mode**: Tap **Disable Limits** to exempt CallSync from Android Doze.
4. **OEM Auto-Start & App Lock**: Tap **Open OEM Settings** to enable Autostart / "Never sleeping apps" and lock CallSync in the Recents switcher.

---

## 4. Demo Mode vs. Live Server Configuration
- **Debug builds** start with **Demo Mock Mode** enabled so you can immediately test **Owner**, **Manager**, and **Salesperson** views, role switching, Media3 player controls, CRM approvals, and the Upload Queue offline.
- **Connecting to live CRM**:
  1. Register a device inside Web CRM (`/settings?tab=devices`) and copy its `cs_dev_...` token.
  2. Disable **Demo Mock Mode** on the Login screen (or Settings).
  3. Set **Server Endpoint URL**:
     - Android Emulator: `http://10.0.2.2:3000/`
     - Physical phone on same Wi-Fi: `http://<YOUR_PC_LAN_IP>:3000/`
     - Production: `https://crm.yourdomain.com/`
  4. Paste the `cs_dev_...` token in **Settings → Server & Device Auth**.

## 5. External Config Needed for Play / Release Builds
- Configure a release signing keystore (`signingConfigs.release`) and supply secrets via environment variables or `keystore.properties` (never commit `.jks` files).
- Use **HTTPS** endpoints only in production (`android:usesCleartextTraffic="false"` in release network security config).
- Pair with a real Android `CallRecorder` / OEM built-in call recorder because Android restricts third-party direct call-audio recording APIs without Accessibility/root (which CallSync intentionally avoids for Play/security compliance).
