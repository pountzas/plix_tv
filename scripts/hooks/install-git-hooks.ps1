<#
Installs tracked git hooks for this clone by pointing core.hooksPath at .githooks/.
Does not change the global git config. Safe to re-run.

On Windows, Git for Windows runs hook scripts with sh; no extra install step is required
beyond this config. Puppet's pre-push guard chains into the same hooks directory when enabled.
#>
param()

$ErrorActionPreference = 'Stop'
$top = (git rev-parse --show-toplevel).Trim()
if (-not $top) { Write-Error 'not inside a git worktree' }

Push-Location $top
try {
  git config core.hooksPath .githooks
  Write-Output "git hooks: core.hooksPath=.githooks (run pre-commit from $top/.githooks/pre-commit)"
}
finally {
  Pop-Location
}