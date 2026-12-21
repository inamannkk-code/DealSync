param(
    [string]$Message = "chore: sync local CallSync CRM updates"
)
$ErrorActionPreference = "Stop"
Set-Location (Split-Path -Parent $PSScriptRoot)

git pull --rebase --autostash origin main
if (git status --porcelain) {
    git add -A
    git commit -m $Message
    git push origin main
    Write-Host "Changes pushed to GitHub (main)!" -ForegroundColor Green
} else {
    Write-Host "Already up to date — nothing to commit." -ForegroundColor Yellow
}
