$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"
$setupScript = Join-Path $PSScriptRoot "setup.ps1"
$venvPython = Join-Path $backend ".venv\Scripts\python.exe"
$frontendModules = Join-Path $frontend "node_modules"
$apiBaseUrl = if ($env:NEXT_PUBLIC_API_BASE_URL) { $env:NEXT_PUBLIC_API_BASE_URL } else { "http://127.0.0.1:8000" }
$frontendUrl = "http://localhost:3000"
$backendHealthUrl = "http://127.0.0.1:8000/api/health"

function Assert-Command {
  param([string]$Name)
  if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
    throw "$Name is required but was not found on PATH."
  }
}

function Test-PortInUse {
  param([int]$Port)
  return [bool](Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue)
}

function Test-HttpReady {
  param([string]$Url)

  try {
    $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  }
  catch {
    return $false
  }
}

Assert-Command "node"
Assert-Command "npm"
Assert-Command "python"

if (Test-PortInUse 3000) {
  throw "Port 3000 is already in use. Stop the existing frontend server or change the port."
}

if (Test-PortInUse 8000) {
  throw "Port 8000 is already in use. Stop the existing backend server or change the port."
}

if ((-not (Test-Path $venvPython)) -or (-not (Test-Path $frontendModules))) {
  Write-Host "Dependencies are missing. Running setup first..."
  & $setupScript
}

Write-Host "== CryptoSim Pro dev server =="
Write-Host "Backend:  http://127.0.0.1:8000"
Write-Host "Frontend: $frontendUrl"
Write-Host "API URL:  $apiBaseUrl"
Write-Host "Browser will open automatically when the app is ready."
Write-Host "Press Ctrl+C to stop both servers."
Write-Host ""

$backendJob = Start-Job -Name "cryptosim-backend" -ScriptBlock {
  param($backendPath, $pythonPath)
  Set-Location $backendPath
  & $pythonPath -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000 2>&1
} -ArgumentList $backend, $venvPython

$frontendJob = Start-Job -Name "cryptosim-frontend" -ScriptBlock {
  param($frontendPath, $apiUrl)
  Set-Location $frontendPath
  $env:NEXT_PUBLIC_API_BASE_URL = $apiUrl
  & npm run dev -- --hostname 127.0.0.1 --port 3000 2>&1
} -ArgumentList $frontend, $apiBaseUrl

try {
  $browserOpened = $false

  while ($true) {
    Receive-Job -Job $backendJob, $frontendJob

    if (-not $browserOpened -and (Test-HttpReady $backendHealthUrl) -and (Test-HttpReady $frontendUrl)) {
      Write-Host ""
      Write-Host "CryptoSim Pro is ready: $frontendUrl"
      Start-Process $frontendUrl
      $browserOpened = $true
    }

    $failedJobs = @($backendJob, $frontendJob) | Where-Object { $_.State -in @("Failed", "Stopped", "Completed") }
    if ($failedJobs.Count -gt 0) {
      foreach ($job in $failedJobs) {
        Write-Host ""
        Write-Host "Server job '$($job.Name)' exited with state $($job.State)."
        Receive-Job -Job $job
      }
      break
    }

    Start-Sleep -Milliseconds 500
  }
}
finally {
  Write-Host ""
  Write-Host "Stopping CryptoSim Pro dev servers..."
  Stop-Job -Job $backendJob, $frontendJob -ErrorAction SilentlyContinue
  Remove-Job -Job $backendJob, $frontendJob -Force -ErrorAction SilentlyContinue
}
