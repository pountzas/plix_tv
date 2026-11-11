import { expect, test } from 'vitest'
import { castSessionBody } from './castSessionBody'

test('cast session body targets the TV and sends the fixed TV codec profile', () => {
  expect(castSessionBody('media1', 'movie', 'tv-1')).toEqual({
    mediaId: 'media1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
    clientCapabilities: {
      video: ['h264', 'hevc'],
      audio: ['aac'],
      containers: ['mp4', 'mkv'],
    },
  })
})
