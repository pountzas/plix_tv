import { describe, expect, it } from 'vitest'
import {
  initialMpvPlaybackState,
  reduceMpvPlayerEvent,
} from './mpvPlayerTypes'

describe('reduceMpvPlayerEvent', () => {
  it('updates position, duration, and pause flags', () => {
    let state = initialMpvPlaybackState()
    state = reduceMpvPlayerEvent(state, {
      kind: 'time-pos',
      positionMs: 1_500,
    })
    state = reduceMpvPlayerEvent(state, {
      kind: 'duration',
      durationMs: 120_000,
    })
    state = reduceMpvPlayerEvent(state, { kind: 'pause', paused: true })
    expect(state).toEqual({
      positionMs: 1_500,
      durationMs: 120_000,
      paused: true,
      audioTracks: [],
      subtitleTracks: [],
      audioId: null,
      subtitleId: null,
    })
  })
})