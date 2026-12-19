import { describe, expect, test } from 'vitest'
import { buildDeviceEventsPollUrl, buildDeviceEventsUrl } from './deviceEventUrls'

describe('deviceEventUrls', () => {
  test('builds SSE and poll URLs', () => {
    const base = 'https://192.168.1.5:32400/'
    expect(buildDeviceEventsUrl(base, 'dev-1')).toBe(
      'https://192.168.1.5:32400/api/devices/dev-1/events',
    )
    expect(buildDeviceEventsPollUrl(base, 'dev-1')).toBe(
      'https://192.168.1.5:32400/api/devices/dev-1/events/poll',
    )
  })
})