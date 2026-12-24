# Puppet tdd-proof.ps1 uses this when present: same touched-app tests as CI discovery,
# with an explicit media-db build so media-server manifest-path tests link correctly.
$ErrorActionPreference = 'Continue'
$root = (git rev-parse --show-toplevel).Trim()
Set-Location $root
$max = 0

cargo clean -p media-db -p media-server
cargo build -p media-db -p media-server
if ($LASTEXITCODE -gt $max) { $max = $LASTEXITCODE }

Push-Location (Join-Path $root 'apps/desktop')
npm run test -- --run
if ($LASTEXITCODE -gt $max) { $max = $LASTEXITCODE }
Pop-Location

Push-Location (Join-Path $root 'packages/api-spec')
if (-not (Test-Path -LiteralPath 'node_modules')) { npm ci }
npm test
if ($LASTEXITCODE -gt $max) { $max = $LASTEXITCODE }
Pop-Location

cargo test --manifest-path (Join-Path $root 'crates/media-server/Cargo.toml')
if ($LASTEXITCODE -gt $max) { $max = $LASTEXITCODE }

exit $max