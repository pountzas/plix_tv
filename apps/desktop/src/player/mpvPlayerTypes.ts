export type MpvTrack = {
  id: number
  title: string
  language: string | null
}

export type MpvPlayerEvent =
  | { kind: 'time-pos'; positionMs: number }
  | { kind: 'duration'; durationMs: number }
  | { kind: 'pause'; paused: boolean }
  | {
      kind: 'track-list'
      audio: MpvTrack[]
      subtitles: MpvTrack[]
    }
  | { kind: 'audio-id'; id: number }
  | { kind: 'subtitle-id'; id: number | null }

export type MpvPlaybackState = {
  positionMs: number
  durationMs: number
  paused: boolean
  audioTracks: MpvTrack[]
  subtitleTracks: MpvTrack[]
  audioId: number | null
  subtitleId: number | null
}

export const initialMpvPlaybackState = (): MpvPlaybackState => ({
  positionMs: 0,
  durationMs: 0,
  paused: false,
  audioTracks: [],
  subtitleTracks: [],
  audioId: null,
  subtitleId: null,
})

export function reduceMpvPlayerEvent(
  state: MpvPlaybackState,
  event: MpvPlayerEvent,
): MpvPlaybackState {
  switch (event.kind) {
    case 'time-pos':
      return { ...state, positionMs: event.positionMs }
    case 'duration':
      return { ...state, durationMs: event.durationMs }
    case 'pause':
      return { ...state, paused: event.paused }
    case 'track-list':
      return {
        ...state,
        audioTracks: event.audio,
        subtitleTracks: event.subtitles,
      }
    case 'audio-id':
      return { ...state, audioId: event.id }
    case 'subtitle-id':
      return { ...state, subtitleId: event.id }
    default: {
      const _exhaustive: never = event
      return state
    }
  }
}

export function formatMpvTrackButtonLabel(
  track: MpvTrack | null,
  offLabel: string,
): string {
  if (track == null) {
    return offLabel
  }
  if (track.title.trim() !== '') {
    return track.title
  }
  if (track.language != null && track.language.trim() !== '') {
    return track.language
  }
  return `Track ${track.id.toString()}`
}