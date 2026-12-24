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
  assert.match(yaml, /directory:\s*"\/apps\/landing"/)
  assert.match(yaml, /directory:\s*"\/packages\/api-spec"/)
  assert.match(yaml, /directory:\s*"\/packages\/watch-providers"/)
  assert.match(yaml, /directory:\s*"\/apps\/desktop\/src-tauri"/)
  assert.match(yaml, /directory:\s*"\/"\s*$/m)

  const blocks = yaml.split(/^\s*- package-ecosystem:/m).slice(1)
  assert.equal(blocks.length, 8, 'expected eight update entries')
  for (const block of blocks) {
    assert.match(block, /target-branch:\s*dev/)
    assert.match(block, /interval:\s*weekly/)
    assert.match(block, /groups:/)
    assert.match(block, /update-types:/)
    assert.match(block, /- minor/)
    assert.match(block, /- patch/)
  }
})
