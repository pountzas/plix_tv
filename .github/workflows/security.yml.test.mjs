import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'security.yml')

test('security.yml scans code, dependencies, and secrets on pull requests and a weekly schedule', () => {
  assert.equal(existsSync(workflowPath), true, 'security.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.match(yaml, /pull_request/)
  assert.match(yaml, /\bdev\b/)
  assert.match(yaml, /\bmain\b/)
  assert.match(yaml, /schedule/)
  assert.match(yaml, /cron:/)

  assert.match(yaml, /github\/codeql-action/)
  assert.match(yaml, /javascript-typescript/)
  assert.match(yaml, /language:\s*rust\b/)
  assert.match(yaml, /build-mode:\s*none/)

  assert.match(yaml, /cargo audit/)
  assert.match(yaml, /npm audit --audit-level=high/)
  assert.match(yaml, /apps\/desktop/)
  assert.match(yaml, /apps\/mobile/)
  assert.match(yaml, /packages\/api-spec/)
  assert.match(yaml, /apps\/desktop\/src-tauri/)

  assert.match(yaml, /gitleaks detect/)
  assert.match(yaml, /GITLEAKS_VERSION:\s*8\.24\.2/)
  assert.doesNotMatch(yaml, /gitleaks\/gitleaks-action/)
  assert.match(yaml, /cancel-in-progress:\s*\$\{\{\s*github\.event_name == 'pull_request'\s*\}\}/)
  assert.match(yaml, /GITLEAKS_SHA256:\s*fa0500f6b7e41d28791ebc680f5dd9899cd42b58629218a5f041efa899151a8e/)
  assert.match(yaml, /sha256sum -c -/)
  assert.match(yaml, /git cat-file -e "\$\{BEFORE\}\^\{commit\}"/)
  assert.doesNotMatch(yaml, /push:[\s\S]*branches:[\s\S]*-\s*dev/)
  assert.match(yaml, /workflow_dispatch/)
  assert.match(
    yaml,
    /if:[\s\S]*github\.event_name == 'schedule'[\s\S]*github\.event_name == 'workflow_dispatch'[\s\S]*github\.base_ref == 'main'/,
  )
  assert.match(yaml, /security\.yml\.test\.mjs/)
  assert.match(yaml, /dependabot\.yml\.test\.mjs/)

  assert.match(yaml, /upload:\s*never/)
  assert.match(yaml, /output:\s*codeql-results/)
  assert.match(yaml, /actions\/upload-artifact@v4/)
  assert.match(yaml, /if:\s*always\(\)/)
  assert.match(yaml, /codeql-sarif-\$\{\{\s*matrix\.language\s*\}\}/)
  assert.match(yaml, /path:\s*codeql-results/)
  assert.match(yaml, /select\(\.level == "error"\)/)
  assert.doesNotMatch(yaml, /security-events:\s*write/)
  assert.doesNotMatch(yaml, /continue-on-error/)
  assert.doesNotMatch(yaml, /head\.repo\.fork/)

  assert.doesNotMatch(yaml, /TAURI_SIGNING/)
  assert.doesNotMatch(yaml, /EXPO_TOKEN/)
  assert.doesNotMatch(yaml, /ANDROID_KEYSTORE/)
  assert.doesNotMatch(yaml, /continue-on-error:\s*true/)
})
