import { expect, test } from 'vitest'
import { createPinnedFetch, rejectUnpinnedHttps } from './pinnedFetch'

test('rejectUnpinnedHttps blocks https without a pin', () => {
  expect(() => rejectUnpinnedHttps('https://10.0.0.8:32400/health', null)).toThrow(
    /unpinned certificate rejected/,
  )
})

test('createPinnedFetch rejects wrong peer certificate hash', async () => {
  const pinned = 'a'.repeat(64)
  const fetchImpl = createPinnedFetch(pinned, async () => 'b'.repeat(64), async () =>
    new Response('ok'),
  )
  await expect(fetchImpl('https://10.0.0.8:32400/health')).rejects.toThrow(
    /certificate pin mismatch/,
  )
})

test('createPinnedFetch allows matching pin', async () => {
  const pinned = 'ab'.repeat(32)
  const fetchImpl = createPinnedFetch(pinned, async () => pinned, async () =>
    new Response('{"ok":true}', { status: 200 }),
  )
  const response = await fetchImpl('https://10.0.0.8:32400/health')
  expect(response.status).toBe(200)
})