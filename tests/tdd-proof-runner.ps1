# Runs hook unit tests for puppet tdd-proof.ps1 (no npm package in scripts/hooks).
$ErrorActionPreference = 'Stop'
$top = (git rev-parse --show-toplevel).Trim()
if (-not $top) { Write-Error 'not in a git worktree' }
Push-Location $top
try {
  & node --test scripts/hooks/rust-pre-commit-plan.test.mjs
  exit $LASTEXITCODE
}
finally {
  Pop-Location
}