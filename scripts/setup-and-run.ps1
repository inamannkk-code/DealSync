$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

Write-Host "`n=== CallSync CRM: One-Click Local Setup ===" -ForegroundColor Cyan

# 1. Pull latest code from GitHub
if (Test-Path ".git") {
    Write-Host "[1/5] Syncing latest code from GitHub (main)..."
    git pull --ff-only origin main 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "  (Skipping pull — local commits or offline)" -ForegroundColor Yellow
    }
}

# 2. Ensure .env exists (required by Prisma CLI & Next.js) with generated secrets
if (-not (Test-Path ".env")) {
    Write-Host "[2/5] Creating .env with secure random keys..."
    Copy-Item ".env.example" ".env"
    $encKey = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    $sessKey = node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
    (Get-Content ".env") `
        -replace 'CALLSYNC_ENCRYPTION_KEY=""', "CALLSYNC_ENCRYPTION_KEY=`"$encKey`"" `
        -replace 'CALLSYNC_SESSION_SECRET=""', "CALLSYNC_SESSION_SECRET=`"$sessKey`"" |
        Set-Content ".env"
} else {
    Write-Host "[2/5] Found existing .env — keeping it."
}

# 3. Install dependencies
if (-not (Test-Path "node_modules")) {
    Write-Host "[3/5] Installing npm dependencies..."
    npm install
} else {
    Write-Host "[3/5] node_modules ready."
}

# 4. Initialize Prisma SQLite DB & seed sample data (idempotent)
Write-Host "[4/5] Preparing SQLite database and demo seed..."
npx prisma generate
npx prisma db push --skip-generate
npx tsx prisma/seed.ts

# 5. Optional: Install APK automatically if an Android phone is connected via ADB
if (Get-Command adb -ErrorAction SilentlyContinue) {
    $devices = adb devices | Select-String -Pattern "\tdevice$"
    if ($devices) {
        Write-Host "[Bonus] Android device detected — installing CallSync APK..." -ForegroundColor Green
        $apkLocal = "android\app\build\outputs\apk\debug\app-debug.apk"
        if (-not (Test-Path $apkLocal)) {
            git fetch origin apk-download 2>$null
            $tempApk = Join-Path $env:TEMP "CallSync-CRM-v1.0.0-debug.apk"
            git show origin/apk-download:CallSync-CRM-v1.0.0-debug.apk > $null 2>&1
            if ($LASTEXITCODE -eq 0) {
                cmd /c "git show origin/apk-download:CallSync-CRM-v1.0.0-debug.apk > `"$tempApk`""
                $apkLocal = $tempApk
            }
        }
        if (Test-Path $apkLocal) {
            adb install -r "$apkLocal"
            adb shell monkey -p com.callsync.crm -c android.intent.category.LAUNCHER 1 | Out-Null
            Write-Host "  APK installed and launched on your phone!" -ForegroundColor Green
        }
    } else {
        Write-Host "  (No authorized Android phone detected by adb — skipping APK install)" -ForegroundColor Yellow
    }
}

# 6. Start Next.js dev server and open browser
Write-Host "[5/5] Starting CallSync CRM at http://localhost:3000 ..." -ForegroundColor Green
Start-Job -ScriptBlock {
    Start-Sleep -Seconds 4
    Start-Process "http://localhost:3000"
} | Out-Null
npm run dev
