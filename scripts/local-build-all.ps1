# Local artifacts on this machine (not GitHub Actions).
# Windows: desktop MSI/NSIS + Android TV debug APK + mobile release APK.
$ErrorActionPreference = 'Stop'
$Root = (git -C $PSScriptRoot rev-parse --show-toplevel)
$Stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$Out = Join-Path $Root "dist\local-builds\$Stamp"
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$Log = Join-Path $Out 'build.log'
function Log([string]$msg) {
  $line = "[$(Get-Date -Format 'HH:mm:ss')] $msg"
  Write-Host $line
  Add-Content -Path $Log -Value $line
}
function Run-Native([scriptblock]$Block) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $Block
  $code = $LASTEXITCODE
  $ErrorActionPreference = $prev
  if ($code -ne 0) { throw "command failed (exit $code)" }
}

Log "Output: $Out"
Log "Head: $(git -C $Root rev-parse --short HEAD) on $(git -C $Root branch --show-current)"

Log 'Prep: download Windows playback sidecars'
Push-Location (Join-Path $Root 'apps\desktop')
Run-Native { node scripts/download-windows-sidecars.mjs src-tauri/binaries }
Pop-Location

Log 'Prep: cargo build media-server (release)'
Push-Location $Root
Run-Native { cargo build --release -p media-server }
$msDest = Join-Path $Root 'apps\desktop\src-tauri\binaries\media-server-x86_64-pc-windows-msvc.exe'
Copy-Item (Join-Path $Root 'target\release\media-server.exe') $msDest -Force
Pop-Location

$tvLog = Join-Path $Out 'android-tv.log'
$tvErr = Join-Path $Out 'android-tv.err.log'
$mobileLog = Join-Path $Out 'mobile.log'
$mobileErr = Join-Path $Out 'mobile.err.log'
$desktopLog = Join-Path $Out 'desktop.log'
$mobileOut = Join-Path $Out 'plix-mobile-release.apk'
$gradlew = Join-Path $Root 'gradlew.bat'
$mobileScript = Join-Path $Root 'scripts\local-build-mobile-android.ps1'
$tauriLocalConf = Join-Path $Root 'apps\desktop\src-tauri\tauri.local.conf.json'
if (-not (Test-Path $tauriLocalConf)) {
  throw "Missing $tauriLocalConf (createUpdaterArtifacts must be false for local unsigned builds)"
}

Log 'Parallel: Android TV assembleDebug + desktop tauri; mobile runs after (one Gradle at a time)'

$tvProc = Start-Process -FilePath $gradlew -ArgumentList ':android-tv:assembleDebug', '--no-daemon' `
  -WorkingDirectory $Root -RedirectStandardOutput $tvLog -RedirectStandardError $tvErr -PassThru -NoNewWindow

Push-Location (Join-Path $Root 'apps\desktop')
$prev = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
npm run tauri build -- --config src-tauri/tauri.local.conf.json 2>&1 | Tee-Object -FilePath $desktopLog
$desktopExit = $LASTEXITCODE
$ErrorActionPreference = $prev
Pop-Location

if (-not $tvProc.HasExited) {
  Wait-Process -Id $tvProc.Id
} else {
  Log "Android TV process already finished (exit $($tvProc.ExitCode))"
}

Log 'Mobile: expo prebuild + assembleRelease (sequential after TV Gradle)'
$mobileArg = "-NoProfile -ExecutionPolicy Bypass -File `"$mobileScript`" -RepoRoot `"$Root`" -ApkOut `"$mobileOut`" -LogPath `"$mobileLog`""
$mobileProc = Start-Process -FilePath 'powershell.exe' -ArgumentList $mobileArg `
  -RedirectStandardError $mobileErr -Wait -PassThru -NoNewWindow
$mobileExit = $mobileProc.ExitCode

if ($desktopExit -ne 0) {
  Log "Desktop tauri build failed (exit $desktopExit); see $desktopLog"
  throw 'desktop tauri build failed'
}
if ($tvProc.ExitCode -ne 0) {
  Log "Android TV failed (exit $($tvProc.ExitCode)); see $tvLog / $tvErr"
  throw 'android-tv assembleDebug failed'
}
if ($mobileExit -ne 0 -or -not (Test-Path $mobileOut)) {
  Log "Mobile failed (exit $mobileExit); see $mobileLog / $mobileErr"
  throw 'mobile assembleRelease failed'
}

$bundleRoot = Join-Path $Root 'apps\desktop\src-tauri\target\release\bundle'
$msi = Get-ChildItem -Path (Join-Path $bundleRoot 'msi') -Filter '*.msi' -ErrorAction SilentlyContinue | Select-Object -First 1
$nsis = Get-ChildItem -Path (Join-Path $bundleRoot 'nsis') -Filter '*-setup.exe' -ErrorAction SilentlyContinue | Select-Object -First 1
if ($msi) { Copy-Item $msi.FullName (Join-Path $Out $msi.Name) -Force; Log "Desktop MSI: $($msi.Name)" }
if ($nsis) { Copy-Item $nsis.FullName (Join-Path $Out $nsis.Name) -Force; Log "Desktop NSIS: $($nsis.Name)" }
if (-not $msi -and -not $nsis) { throw 'Desktop build produced no MSI/NSIS under target/release/bundle' }

$tvApk = Get-ChildItem -Path (Join-Path $Root 'apps\android-tv\build\outputs\apk\debug') -Filter '*.apk' | Select-Object -First 1
if (-not $tvApk) { throw 'Android TV debug APK not found' }
Copy-Item $tvApk.FullName (Join-Path $Out 'plix-android-tv-debug.apk') -Force
Log 'Android TV APK copied'
Log "Mobile APK: $mobileOut"

Log 'DONE — all three apps built locally'
Write-Output "PROOF: local builds in $Out"