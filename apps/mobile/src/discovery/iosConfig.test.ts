import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const appJson = JSON.parse(
  readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../app.json'), 'utf8'),
) as {
  expo: {
    ios?: {
      bundleIdentifier?: string
      supportsTablet?: boolean
      infoPlist?: { NSLocalNetworkUsageDescription?: string; NSBonjourServices?: string[] }
    }
  }
}

test('expo ios target has the Plix bundle identifier and local network permission', () => {
  expect(appJson.expo.ios?.supportsTablet).toBe(true)
  expect(appJson.expo.ios?.bundleIdentifier).toBe('com.plixtv.mobile')
  expect(appJson.expo.ios?.infoPlist?.NSLocalNetworkUsageDescription).toMatch(/Plix/i)
  expect(appJson.expo.ios?.infoPlist?.NSBonjourServices).toEqual(['_plix._tcp'])
})
