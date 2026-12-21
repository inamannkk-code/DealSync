# CallSync CRM — Android APK Download (Updated Build)

1. Tap **`CallSync-CRM-v1.0.0-debug.apk`** below and choose **Download raw file**.
2. Open it on your Android phone (Android 8.0+ / API 26+) and allow **Install unknown apps** if prompted.
3. Launch **CallSync CRM** — **Demo Mock Mode** is enabled by default in this debug build so you can immediately test **Owner**, **Manager**, and **Salesperson** views, then complete the 4-step **Background Health Shield**.

### Included Fixes in Latest Build
- Edge-to-edge `systemBarsPadding()` and `imePadding()` on Login, Health Shield, Call Detail, and Settings
- Live `ON_RESUME` permission (`READ_PHONE_STATE`, `READ_CALL_LOG`, `READ_MEDIA_AUDIO`) & battery exemption re-checks
- Hardware/gesture `BackHandler` on Call Detail and Health Shield
- Responsive 2×2 KPI grid on Feed (prevents clipping on 360dp phones)
- Theme-aware Dark Mode colors for missed call icons and timestamp chips
- Android 14/15 `startForeground()` crash guard (`try/catch` → `stopSelf()`)
- Proper numeric/decimal/email/password/URI soft keyboards
- Passed `./gradlew lintDebug assembleDebug testDebugUnitTest` (0 lint errors)
