param([Parameter(Mandatory)][string] $Archive)
$ErrorActionPreference = 'Stop'
$profileFolder = Join-Path $env:APPDATA 'Curio'
$library = Join-Path $profileFolder 'curio-library.json'
if (Test-Path $profileFolder) { throw 'A clean disposable Windows profile is required' }
$folder = Join-Path $env:RUNNER_TEMP 'Mimati ZIP'
Expand-Archive -LiteralPath $Archive -DestinationPath $folder
# Keep the Windows executable name and profile stable for the single-instance lock.
$exe = Join-Path $folder 'Curio.exe'
if (!(Test-Path $exe) -or !(Test-Path (Join-Path $folder 'resources/app.asar'))) { throw 'Missing app files' }
foreach ($file in 'LICENSE-MIT', 'LICENSE-APACHE', 'NOTICE') {
  $source = Get-FileHash -LiteralPath (Join-Path $PSScriptRoot "../$file")
  $packaged = Get-FileHash -LiteralPath (Join-Path $folder "resources/licenses/mimati/$file")
  if ($source.Hash -ne $packaged.Hash) { throw "Packaged $file differs from source" }
}
$installers = Get-ChildItem -LiteralPath $folder -File -Recurse -Filter '*.exe' | Where-Object { $_.Name -match 'setup|uninstall' }
if ($installers) { throw 'Unexpected installer in Windows ZIP' }

foreach ($name in 'MimatiShare', 'MimatiMail') {
  $helper = Join-Path $folder "resources/$name.exe"
  if (!(Test-Path -LiteralPath $helper)) { throw "Missing Windows helper $name" }
  $test = Start-Process -FilePath $helper -ArgumentList '--self-test' -Wait -PassThru
  if ($test.ExitCode -ne 0) { throw "Packaged $name failed its self-test" }
}

function Test-MimatiLaunch {
  $app = Start-Process -FilePath $exe -PassThru
  try {
    for ($i = 0; $i -lt 50; $i++) {
      Start-Sleep -Milliseconds 500
      $app.Refresh()
      if ($app.HasExited) { throw 'Mimati exited at launch' }
      if (($app.MainWindowTitle -like 'Mimati*') -and (Test-Path $library)) { break }
    }
    if ($app.MainWindowTitle -notlike 'Mimati*') { throw 'Mimati did not open a window' }
    node scripts/check-first-launch.cjs "$library"
    if ($LASTEXITCODE -ne 0) { throw 'Invalid library' }
  } finally {
    if (!$app.HasExited) {
      $app.CloseMainWindow() | Out-Null
      if (!$app.WaitForExit(15000)) { throw 'Mimati did not quit normally' }
    }
  }
  if ($app.ExitCode -ne 0) { throw 'Mimati returned an error on exit' }
}

Test-MimatiLaunch
$originalHash = (Get-FileHash -LiteralPath $library -Algorithm SHA256).Hash
# Reopen with an older update preference and a harmless cache marker.
$cache = Join-Path $profileFolder 'installer-cache'
New-Item -ItemType Directory -Path $cache -Force | Out-Null
$marker = Join-Path $cache (('a' * 64) + '.exe')
Set-Content -Path $marker -Value 'inert test data'
Set-Content -Path (Join-Path $profileFolder 'update-source.json') -Value '{"enabled":true}'
Test-MimatiLaunch
if (!(Test-Path $marker)) { throw 'Legacy cache was modified' }
if ((Get-FileHash -LiteralPath $library -Algorithm SHA256).Hash -ne $originalHash) { throw 'Library changed' }
Write-Host 'Verified the Windows ZIP opened and closed twice with unchanged library SHA-256.'
