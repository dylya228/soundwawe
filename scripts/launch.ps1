$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$nodeExe = 'C:\Users\weather\AppData\Local\Programs\nodejs\node.exe'
if (-not (Test-Path $nodeExe)) {
  $cmd = Get-Command node -ErrorAction SilentlyContinue
  if ($cmd) { $nodeExe = $cmd.Source }
}

if (-not $nodeExe -or -not (Test-Path $nodeExe)) {
  Write-Host 'Node.js not found. Please install Node.js.' -ForegroundColor Red
  Read-Host 'Press Enter to exit'
  exit 1
}

function Test-SoundWaveReady {
  try {
    $res = Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 -Uri 'http://127.0.0.1:3845/api/network-info'
    return ($res.StatusCode -eq 200)
  } catch {
    return $false
  }
}

if (-not (Test-SoundWaveReady)) {
  $dataDir = Join-Path $root 'data'
  New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
  $logOut = Join-Path $dataDir 'server.log'
  $logErr = Join-Path $dataDir 'server-error.log'

  Start-Process -FilePath $nodeExe `
    -ArgumentList "`"$(Join-Path $root 'server\index.js')`"" `
    -WorkingDirectory $root `
    -WindowStyle Minimized `
    -RedirectStandardOutput $logOut `
    -RedirectStandardError $logErr

  $ready = $false
  for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 400
    if (Test-SoundWaveReady) {
      $ready = $true
      break
    }
  }

  if (-not $ready) {
    Write-Host 'Server failed to start on port 3845. Check data\server-error.log' -ForegroundColor Red
    if (Test-Path $logErr) { Get-Content $logErr }
    Read-Host 'Press Enter to exit'
    exit 1
  }
}

$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$edge64 = 'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
$chrome = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
$url = 'http://localhost:3845'

if (Test-Path $edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$url", '--window-size=1280,840'
} elseif (Test-Path $edge64) {
  Start-Process -FilePath $edge64 -ArgumentList "--app=$url", '--window-size=1280,840'
} elseif (Test-Path $chrome) {
  Start-Process -FilePath $chrome -ArgumentList "--app=$url", '--window-size=1280,840'
} else {
  Start-Process $url
}
