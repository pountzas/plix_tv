# Repo-level Node test harness for puppet tdd-proof.ps1 (scripts/hooks, .github contract tests).
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
  & node --test `
    scripts/hooks/rust-pre-commit-plan.test.mjs `
    scripts/hooks/eslint-pre-commit-plan.test.mjs
  exit $LASTEXITCODE
} finally {
  Pop-Location
}