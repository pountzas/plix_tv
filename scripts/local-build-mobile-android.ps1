param(
  [Parameter(Mandatory)] [string] $RepoRoot,
  [Parameter(Mandatory)] [string] $ApkOut,
  [Parameter(Mandatory)] [string] $LogPath
)
$ErrorActionPreference = 'Stop'
$mobile = Join-Path $RepoRoot 'apps\mobile'
Set-Location $mobile
if (-not (Test-Path 'android')) {
  $env:CI = '1'
  npx expo prebuild --platform android 2>&1 | Tee-Object -FilePath $LogPath
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
Set-Location android
# Expo prebuild may pull Gradle 9.x; React Native 0.88 expects 8.11.x (match repo root).
$wrapper = Join-Path (Get-Location) 'gradle\wrapper\gradle-wrapper.properties'
$wrapperText = Get-Content $wrapper -Raw
$wrapperText = $wrapperText -replace 'gradle-9\.\d+\.\d+-bin\.zip', 'gradle-8.13-bin.zip'
if ($wrapperText -notmatch 'gradle-8\.13-bin\.zip') {
  $wrapperText = $wrapperText -replace 'gradle-8\.\d+\.\d+-bin\.zip', 'gradle-8.13-bin.zip'
}
Set-Content -Path $wrapper -Value $wrapperText -NoNewline
.\gradlew.bat assembleRelease --no-daemon 2>&1 | Tee-Object -FilePath $LogPath -Append
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$built = Join-Path (Get-Location) 'app\build\outputs\apk\release\app-release.apk'
if (-not (Test-Path $built)) {
  Write-Error "APK not found at $built"
  exit 1
}
Copy-Item $built $ApkOut -Force
exit 0