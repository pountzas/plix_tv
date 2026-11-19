import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '../../../..')

test('docs/release.md documents OTA runtime, channels, and EAS Update Free limits', () => {
  const releaseMd = readFileSync(join(repoRoot, 'docs/release.md'), 'utf8')

  expect(releaseMd).toMatch(/fingerprint/i)
  expect(releaseMd).toMatch(/preview.*production|production.*preview/i)
  expect(releaseMd).toMatch(/eas update:republish/i)
  expect(releaseMd).toMatch(/1,?000|1K/i)
  expect(releaseMd).toMatch(/https:\/\/expo\.dev\/pricing/)
})