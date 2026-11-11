import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const appJson = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../app.json'), 'utf8'),
) as { expo: { ios?: { bundleIdentifier?: string; supportsTablet?: boolean } } }

test('expo ios target has the Plix bundle identifier', () => {
  expect(appJson.expo.ios?.supportsTablet).toBe(true)
  expect(appJson.expo.ios?.bundleIdentifier).toBe('com.plixtv.mobile')
})
