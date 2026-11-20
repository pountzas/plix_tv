import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'
import { APP_VERSION } from './appVersion'

const mobileRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..',
)

test('APP_VERSION matches app.json expo.version', () => {
  const raw = readFileSync(path.join(mobileRoot, 'app.json'), 'utf8')
  const config = JSON.parse(raw) as { expo: { version: string } }
  expect(APP_VERSION).toBe(config.expo.version)
})