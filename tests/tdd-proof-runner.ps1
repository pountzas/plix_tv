# Runs CI workflow contract tests for puppet tdd-proof.ps1 (node has no package.json test script).
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$top = Resolve-Path (Join-Path $PSScriptRoot '..')
Set-Location $top
node --test .github/workflows/ci.yml.test.mjs
exit $LASTEXITCODE