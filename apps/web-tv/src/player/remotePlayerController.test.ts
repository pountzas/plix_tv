import { describe, expect, test } from 'vitest'
import { createRemotePlayerController } from './remotePlayerController'

function fakePlayer() {
  return {
    paused: false,
    resumed: false,
    stopped: false,
    lastSeekMs: null as number | null,
    pause() {
      this.paused = true
    },
    resume() {
      this.resumed = true
    },
    seekMs(ms: number) {
      this.lastSeekMs = ms
    },
    stop() {
      this.stopped = true
    },
  }
}

describe('remotePlayerController', () => {
  test('play invokes onPlay and stop ignores stale session', () => {
    let played: [string, string | null, number] | null = null
    let stopCalls = 0
    const controller = createRemotePlayerController({
      onPlay: (url, sessionId, start) => {
        played = [url, sessionId, start]
      },
      onStop: () => {
        stopCalls += 1
      },
    })
    controller.load('https://h/stream/a', 'sess-1', 5000)
    expect(played).toEqual(['https://h/stream/a', 'sess-1', 5000])

    const player = fakePlayer()
    controller.attach(player)
    controller.stop('sess-a')
    expect(player.stopped).toBe(false)
    expect(stopCalls).toBe(0)
    controller.stop('sess-1')
    expect(player.stopped).toBe(true)
    expect(stopCalls).toBe(1)
  })

  test('pending seek applies on attach', () => {
    const controller = createRemotePlayerController({
      onPlay: () => {},
      onStop: () => {},
    })
    controller.seekMs(42_000)
    controller.pause()
    const player = fakePlayer()
    controller.attach(player)
    expect(player.lastSeekMs).toBe(42_000)
    expect(player.paused).toBe(true)
  })
})