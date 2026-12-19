import { describe, expect, test } from 'vitest'
import { createPollEventsFetch } from './pollFetchAdapter'

describe('pollFetchAdapter', () => {
  test('unwraps events array from poll response', async () => {
    const inner: typeof fetch = async () =>
      new Response(JSON.stringify({ events: [{ type: 'Pause' }] }), {
        status: 200,
      })
    const adapted = createPollEventsFetch(inner)
    const response = await adapted('https://host/api/devices/tv/events/poll')
    expect(await response.json()).toEqual([{ type: 'Pause' }])
  })
})