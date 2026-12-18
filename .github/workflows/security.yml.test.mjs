import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'security.yml')

test('security.yml scans dependencies and secrets on pull requests and a weekly schedule', () => {
  assert.equal(existsSync(workflowPath), true, 'security.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.match(yaml, /pull_request/)
  assert.match(yaml, /\bdev\b/)
  assert.match(yaml, /\bmain\b/)
  assert.match(yaml, /schedule/)
  assert.match(yaml, /cron:/)

  // CodeQL is off to save Actions minutes until the 2026-12-01 reset; restore it after that.
  assert.doesNotMatch(yaml, /codeql/i)
  // Secret scan must run on every PR, including docs-only changes.
  assert.doesNotMatch(yaml, /paths-ignore/)

  assert.match(yaml, /cargo audit/)
  assert.match(yaml, /npm audit --audit-level=high/)
  assert.match(yaml, /apps\/desktop/)
  assert.match(yaml, /apps\/mobile/)
  assert.match(yaml, /apps\/landing/)
  assert.match(yaml, /packages\/api-spec/)
  assert.match(yaml, /apps\/desktop\/src-tauri/)

  assert.match(yaml, /gitleaks detect/)
  assert.match(yaml, /GITLEAKS_VERSION:\s*8\.24\.2/)
  assert.doesNotMatch(yaml, /gitleaks\/gitleaks-action/)
  assert.match(yaml, /cancel-in-progress:\s*\$\{\{\s*github\.event_name == 'pull_request'\s*\}\}/)
  assert.match(yaml, /GITLEAKS_SHA256:\s*fa0500f6b7e41d28791ebc680f5dd9899cd42b58629218a5f041efa899151a8e/)
  assert.match(yaml, /sha256sum -c -/)
  assert.doesNotMatch(yaml, /^\s*push:\s*$/m)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(yaml, /security\.yml\.test\.mjs/)
  assert.match(yaml, /dependabot\.yml\.test\.mjs/)

  assert.doesNotMatch(yaml, /security-events:\s*write/)
  assert.doesNotMatch(yaml, /continue-on-error/)
  assert.doesNotMatch(yaml, /head\.repo\.fork/)

  assert.doesNotMatch(yaml, /TAURI_SIGNING/)
  assert.doesNotMatch(yaml, /EXPO_TOKEN/)
  assert.doesNotMatch(yaml, /ANDROID_KEYSTORE/)
  assert.doesNotMatch(yaml, /continue-on-error:\s*true/)
})
