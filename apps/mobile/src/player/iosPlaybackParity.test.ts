import { describe, expect, it } from 'vitest'
import { phoneStreamLoadSource } from './ExpoVideoPlayer'
import {
  buildPhonePlaybackSessionRequest,
  resolvePhoneStreamUrl,
  type PhonePlatform,
} from './phonePlayback'

const PLATFORMS: PhonePlatform[] = ['android', 'ios']
const BASE_URL = 'http://10.0.0.8:32400'
const RELATIVE_STREAM = '/stream/parity-check'
const TOKEN = 'pair-token-abc'

function snapshotForPlatform(platform: PhonePlatform) {
  return {
    sessionBody: buildPhonePlaybackSessionRequest('media-42', 'movie', platform),
    streamUrl: resolvePhoneStreamUrl(BASE_URL, RELATIVE_STREAM, platform),
    streamLoad: phoneStreamLoadSource(
      `${BASE_URL}${RELATIVE_STREAM}`,
      TOKEN,
      platform,
    ),
  }
}

describe('iOS playback parity with Android', () => {
  it('uses the same PlixClient session body and stream URL for android and ios', () => {
    const android = snapshotForPlatform('android')
    const ios = snapshotForPlatform('ios')

    expect(ios.sessionBody).toEqual(android.sessionBody)
    expect(ios.streamUrl).toEqual(android.streamUrl)
    expect(ios.streamLoad).toEqual(android.streamLoad)

    expect(android.sessionBody).toEqual({
      mediaId: 'media-42',
      mediaKind: 'movie',
      clientCapabilities: {
        video: ['h264'],
        audio: ['aac'],
        containers: ['mp4'],
      },
    })
    expect(android.streamUrl).toBe('http://10.0.0.8:32400/stream/parity-check')
    expect(android.streamLoad).toEqual({
      uri: 'http://10.0.0.8:32400/stream/parity-check',
      headers: { Authorization: 'Bearer pair-token-abc' },
    })
  })

  it.each(PLATFORMS)(
    '%s keeps bearer authorization on the stream load payload',
    (platform) => {
      const load = phoneStreamLoadSource('http://lan/stream/1', TOKEN, platform)
      expect(load).toEqual({
        uri: 'http://lan/stream/1',
        headers: { Authorization: 'Bearer pair-token-abc' },
      })
    },
  )
})
