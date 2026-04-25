$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$venvPython = Join-Path $backend ".venv\Scripts\python.exe"

Write-Host "== CryptoSim Pro setup =="

if (-not (Test-Path $venvPython)) {
  Write-Host "Creating backend virtual environment..."
  python -m venv (Join-Path $backend ".venv")
}

Write-Host "Installing backend dependencies..."
& $venvPython -m pip install -r (Join-Path $backend "requirements.txt")

if (-not (Test-Path (Join-Path $frontend "package.json"))) {
  throw "frontend/package.json was not found."
}

Write-Host "Installing frontend dependencies..."
Push-Location $frontend
try {
  npm install --include=dev
}
finally {
  Pop-Location
}

Write-Host ""
Write-Host "Setup complete. Start the app with: npm run dev"
