import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const here = dirname(fileURLToPath(import.meta.url))
const workflowPath = join(here, 'ci.yml')

function eventBlock(yaml, event) {
  const lines = yaml.split(/\r?\n/)
  const start = lines.findIndex((line) => new RegExp(`^\\s*${event}:\\s*$`).test(line))
  if (start < 0) return ''
  const indent = lines[start].match(/^(\s*)/)[1].length
  const body = []
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') {
      body.push(line)
      continue
    }
    const lineIndent = line.match(/^(\s*)/)[1].length
    if (lineIndent <= indent) break
    body.push(line)
  }
  return body.join('\n')
}

test('ci.yml runs on push to dev', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  const push = eventBlock(yaml, 'push')
  assert.match(push, /^\s*branches:\s*$/m)
  assert.match(push, /^\s*-\s*dev\s*$/m)
})

test('android tv job runs every debug unit test', () => {
  const yaml = readFileSync(workflowPath, 'utf8')
  assert.match(yaml, /:android-tv:testDebugUnitTest/)
  assert.doesNotMatch(yaml, /--tests\b/)
  assert.doesNotMatch(yaml, /BrowsePlixTest/)
})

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

  assert.doesNotMatch(yaml, /ffmpeg/i)
  assert.doesNotMatch(yaml, /tauri build/)
  assert.doesNotMatch(yaml, /\bsecrets\./)
})
