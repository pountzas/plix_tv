import { expect, test } from 'vitest'
import { castSessionBody } from './castSessionBody'

test('cast session body falls back to h264 aac mp4 when the TV has not reported', () => {
  expect(castSessionBody('media1', 'movie', 'tv-1')).toEqual({
    mediaId: 'media1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  })
})

test('cast session body falls back to h264 aac mp4 when the reported profile is null', () => {
  expect(castSessionBody('media1', 'movie', 'tv-1', null)).toEqual({
    mediaId: 'media1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
    clientCapabilities: {
      video: ['h264'],
      audio: ['aac'],
      containers: ['mp4'],
    },
  })
})

test('cast session body sends mediaKind episode', () => {
  const caps = {
    video: ['h264'],
    audio: ['aac'],
    containers: ['mp4'],
  }
  expect(castSessionBody('ep-1', 'episode', 'tv-1', caps).mediaKind).toBe('episode')
})

test('cast session body sends the selected TV profile when that TV has reported capabilities', () => {
  const reported = {
    video: ['h264', 'hevc'],
    audio: ['aac', 'ac3', 'eac3'],
    containers: ['mp4', 'mkv'],
  }
  expect(castSessionBody('media1', 'movie', 'tv-1', reported)).toEqual({
    mediaId: 'media1',
    mediaKind: 'movie',
    targetDeviceId: 'tv-1',
    clientCapabilities: reported,
  })
})
