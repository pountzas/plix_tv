import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'ci.yml')

test('PR ci.yml runs cargo and npm tests on ubuntu and macos', () => {
  assert.equal(existsSync(workflowPath), true, 'ci.yml must exist')
  const yaml = readFileSync(workflowPath, 'utf8')

  assert.match(yaml, /pull_request/)
  assert.match(yaml, /\bdev\b/)
  assert.match(yaml, /\bmain\b/)

  assert.match(yaml, /ubuntu-latest/)
  assert.match(yaml, /macos-latest/)
  assert.match(yaml, /matrix/)

  assert.match(yaml, /actions\/checkout@/)
  assert.match(yaml, /dtolnay\/rust-toolchain@stable/)
  assert.match(yaml, /cargo test --workspace/)

  assert.match(yaml, /apps\/mobile/)
  assert.match(yaml, /apps\/desktop/)
  assert.match(yaml, /packages\/api-spec/)
  assert.match(yaml, /npm test/)
  assert.match(yaml, /ci\.yml\.test\.mjs/)
  assert.match(yaml, /BrowsePlixTest/)

  assert.doesNotMatch(yaml, /ffmpeg/i)
  assert.doesNotMatch(yaml, /tauri build/)
  assert.doesNotMatch(yaml, /\bsecrets\./)
})
