#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

echo ""
echo "=== CallSync CRM: One-Click Local Setup ==="

# 1. Pull latest code from GitHub
if [ -d ".git" ]; then
  echo "[1/5] Syncing latest code from GitHub (main)..."
  git pull --ff-only origin main || echo "  (Skipping pull — local changes or offline)"
fi

# 2. Ensure .env exists (required by Prisma CLI & Next.js) with generated secrets
if [ ! -f ".env" ]; then
  echo "[2/5] Creating .env with secure random keys..."
  cp .env.example .env
  ENC_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  SESS_KEY=$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")
  node -e "
    const fs = require('fs');
    let content = fs.readFileSync('.env', 'utf8');
    content = content.replace('CALLSYNC_ENCRYPTION_KEY=\"\"', 'CALLSYNC_ENCRYPTION_KEY=\"${ENC_KEY}\"');
    content = content.replace('CALLSYNC_SESSION_SECRET=\"\"', 'CALLSYNC_SESSION_SECRET=\"${SESS_KEY}\"');
    fs.writeFileSync('.env', content);
  "
else
  echo "[2/5] Found existing .env — keeping it."
fi

# 3. Install dependencies
if [ ! -d "node_modules" ]; then
  echo "[3/5] Installing npm dependencies..."
  npm install
else
  echo "[3/5] node_modules ready."
fi

# 4. Initialize Prisma SQLite DB & seed sample data (idempotent)
echo "[4/5] Preparing SQLite database and demo seed..."
npx prisma generate
npx prisma db push --skip-generate
npx tsx prisma/seed.ts

# 5. Optional: Install APK automatically if an Android phone is connected via ADB
if command -v adb >/dev/null 2>&1; then
  if adb devices | grep -q $'\tdevice$'; then
    echo "[Bonus] Android device detected — installing CallSync APK..."
    APK_PATH="android/app/build/outputs/apk/debug/app-debug.apk"
    if [ ! -f "$APK_PATH" ]; then
      git fetch origin apk-download >/dev/null 2>&1 || true
      TMP_APK="/tmp/CallSync-CRM-v1.0.0-debug.apk"
      if git show origin/apk-download:CallSync-CRM-v1.0.0-debug.apk > "$TMP_APK" 2>/dev/null; then
        APK_PATH="$TMP_APK"
      fi
    fi
    if [ -f "$APK_PATH" ]; then
      adb install -r "$APK_PATH"
      adb shell monkey -p com.callsync.crm -c android.intent.category.LAUNCHER 1 >/dev/null
      echo "  APK installed and launched on your phone!"
    fi
  else
    echo "  (No authorized Android phone detected by adb — skipping APK install)"
  fi
fi

# 6. Open browser & start dev server
echo "[5/5] Starting CallSync CRM at http://localhost:3000 ..."
(sleep 4 && (open "http://localhost:3000" 2>/dev/null || xdg-open "http://localhost:3000" 2>/dev/null || true)) &
npm run dev
