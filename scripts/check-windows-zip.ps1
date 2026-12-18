param([Parameter(Mandatory)][string] $Archive)
$ErrorActionPreference = 'Stop'
$profileFolder = Join-Path $env:APPDATA 'Curio'
$library = Join-Path $profileFolder 'curio-library.json'
if (Test-Path $profileFolder) { throw 'A clean disposable Windows profile is required' }
$folder = Join-Path $env:RUNNER_TEMP 'Curio ZIP'
Expand-Archive -LiteralPath $Archive -DestinationPath $folder
$exe = Join-Path $folder 'Curio.exe'
if (!(Test-Path $exe) -or !(Test-Path (Join-Path $folder 'resources/app.asar'))) { throw 'Missing app files' }
$installers = Get-ChildItem -LiteralPath $folder -File -Recurse -Filter '*.exe' | Where-Object { $_.Name -match 'setup|uninstall' }
if ($installers) { throw 'Unexpected installer in Windows ZIP' }

function Test-CurioLaunch {
  $app = Start-Process -FilePath $exe -PassThru
  try {
    for ($i = 0; $i -lt 50; $i++) {
      Start-Sleep -Milliseconds 500
      $app.Refresh()
      if ($app.HasExited) { throw 'Curio exited at launch' }
      if (($app.MainWindowTitle -like 'Curio*') -and (Test-Path $library)) { break }
    }
    if ($app.MainWindowTitle -notlike 'Curio*') { throw 'Curio did not open a window' }
    node scripts/check-first-launch.cjs "$library"
    if ($LASTEXITCODE -ne 0) { throw 'Invalid library' }
  } finally {
    if (!$app.HasExited) {
      $app.CloseMainWindow() | Out-Null
      if (!$app.WaitForExit(15000)) { throw 'Curio did not quit normally' }
    }
  }
  if ($app.ExitCode -ne 0) { throw 'Curio returned an error on exit' }
}

Test-CurioLaunch
$originalHash = (Get-FileHash -LiteralPath $library -Algorithm SHA256).Hash
# Reopen with an older update preference and a harmless cache marker.
$cache = Join-Path $profileFolder 'installer-cache'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$marker = Join-Path $cache (('a' * 64) + '.exe')
Set-Content -Path $marker -Value 'inert test data'
Set-Content -Path (Join-Path $profileFolder 'update-source.json') -Value '{"enabled":true}'
Test-CurioLaunch
if (!(Test-Path $marker)) { throw 'Legacy cache was modified' }
if ((Get-FileHash -LiteralPath $library -Algorithm SHA256).Hash -ne $originalHash) { throw 'Library changed' }
Write-Host 'Verified the Windows ZIP opened and closed twice with unchanged library SHA-256.'
