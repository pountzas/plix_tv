import { describe, expect, test } from 'vitest'
import { createBrowserPlatform } from './browserPlatform'

describe('browser platform stub', () => {
  test('provides in-memory storage and device name', () => {
    const platform = createBrowserPlatform()
    platform.storage.setItem('token', 'abc')
    expect(platform.storage.getItem('token')).toBe('abc')
    expect(platform.getDeviceName()).toContain('browser')
  })
})