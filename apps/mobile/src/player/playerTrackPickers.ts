import type { PlayerAudioTrack, PlayerSubtitleTrack } from './playerTracks'
import {
  formatAudioPickerLabel,
  formatAudioTrackButton,
  formatSubtitlePickerLabel,
  formatSubtitleTrackButton,
} from './playerTracks'
import type { TrackPickerOption } from './TrackPickerSheet'

export const SUBTITLE_OFF_KEY = '__off__'

export function trackOptionKey(track: PlayerAudioTrack | PlayerSubtitleTrack): string {
  if (track.id !== undefined && track.id !== '') {
    return track.id
  }
  return `${track.language}:${track.label}`
}

export function audioTrackPickerOptions(
  tracks: PlayerAudioTrack[],
  selected: PlayerAudioTrack | null,
): TrackPickerOption[] {
  return tracks.map((track) => ({
    key: trackOptionKey(track),
    label: formatAudioPickerLabel(track, selected),
  }))
}

export function subtitleTrackPickerOptions(
  tracks: PlayerSubtitleTrack[],
  selected: PlayerSubtitleTrack | null,
): TrackPickerOption[] {
  const off: TrackPickerOption = {
    key: SUBTITLE_OFF_KEY,
    label: selected === null ? '✓ Off' : 'Off',
  }
  const trackOptions = tracks.map((track) => ({
    key: trackOptionKey(track),
    label: formatSubtitlePickerLabel(track, selected),
  }))
  return [off, ...trackOptions]
}

export function findAudioTrackByKey(
  tracks: PlayerAudioTrack[],
  key: string,
): PlayerAudioTrack | null {
  return tracks.find((track) => trackOptionKey(track) === key) ?? null
}

export function findSubtitleTrackByKey(
  tracks: PlayerSubtitleTrack[],
  key: string,
): PlayerSubtitleTrack | null {
  if (key === SUBTITLE_OFF_KEY) {
    return null
  }
  return tracks.find((track) => trackOptionKey(track) === key) ?? null
}

export function playerTrackButtonLabels(
  selectedAudio: PlayerAudioTrack | null,
  selectedSubtitle: PlayerSubtitleTrack | null,
): { audio: string; subtitle: string } {
  return {
    audio: formatAudioTrackButton(selectedAudio),
    subtitle: formatSubtitleTrackButton(selectedSubtitle),
  }
}