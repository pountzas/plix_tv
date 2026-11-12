import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const configPath = join(here, 'dependabot.yml')

test('dependabot.yml groups weekly minor and patch updates for npm, cargo, and github-actions', () => {
  assert.equal(existsSync(configPath), true, 'dependabot.yml must exist')
  const yaml = readFileSync(configPath, 'utf8')

  assert.match(yaml, /^version:\s*2\s*$/m)
  assert.match(yaml, /package-ecosystem:\s*npm/)
  assert.match(yaml, /package-ecosystem:\s*cargo/)
  assert.match(yaml, /package-ecosystem:\s*github-actions/)

  assert.match(yaml, /directory:\s*"\/apps\/desktop"/)
  assert.match(yaml, /directory:\s*"\/apps\/mobile"/)
  assert.match(yaml, /directory:\s*"\/packages\/api-spec"/)
  assert.match(yaml, /directory:\s*"\/apps\/desktop\/src-tauri"/)
  assert.match(yaml, /directory:\s*"\/"\s*$/m)

  assert.match(yaml, /interval:\s*weekly/)
  assert.match(yaml, /groups:/)
  assert.match(yaml, /update-types:/)
  assert.match(yaml, /- minor/)
  assert.match(yaml, /- patch/)
})
