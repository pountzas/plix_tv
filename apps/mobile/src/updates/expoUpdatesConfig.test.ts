import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test } from 'vitest'

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '../..')

const appJson = JSON.parse(readFileSync(join(mobileRoot, 'app.json'), 'utf8')) as {
  expo: {
    ios?: { bundleIdentifier?: string }
    android?: { package?: string }
    runtimeVersion?: { policy?: string }
    updates?: {
      url?: string
      checkAutomatically?: string
      fallbackToCacheTimeout?: number
    }
    extra?: { eas?: { projectId?: string } }
    plugins?: string[]
  }
}

const packageJson = JSON.parse(readFileSync(join(mobileRoot, 'package.json'), 'utf8')) as {
  dependencies?: Record<string, string>
}

test('mobile targets Expo SDK 58 with matching React Native and React', () => {
  expect(packageJson.dependencies?.expo).toMatch(/^~58\./)
  expect(packageJson.dependencies?.['react-native']).toBe('0.88.2')
  expect(packageJson.dependencies?.react).toBe('19.3.0')
})

test('expo-updates is installed at the SDK-compatible version', () => {
  expect(packageJson.dependencies?.['expo-updates']).toMatch(/^~58\./)
})

test('android package matches the iOS bundle identifier for native builds', () => {
  expect(appJson.expo.android?.package).toBe('com.plixtv.mobile')
  expect(appJson.expo.android?.package).toBe(appJson.expo.ios?.bundleIdentifier)
})

test('app.json uses fingerprint runtime policy and ON_LOAD update checks', () => {
  expect(appJson.expo.runtimeVersion).toEqual({ policy: 'fingerprint' })
  expect(appJson.expo.updates?.checkAutomatically).toBe('ON_LOAD')
  expect(appJson.expo.updates?.fallbackToCacheTimeout).toBe(0)
})

test('app.json keeps the pinned-http config plugin from origin/dev', () => {
  expect(appJson.expo.plugins).toContain(
    './modules/plix-pinned-http/app.plugin.js',
  )
})

test('app.json points OTA traffic at the linked EAS project', () => {
  const projectId = appJson.expo.extra?.eas?.projectId
  expect(projectId).toMatch(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  )
  expect(appJson.expo.updates?.url).toBe(`https://u.expo.dev/${projectId}`)
})