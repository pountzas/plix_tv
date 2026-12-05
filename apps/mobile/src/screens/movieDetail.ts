import type {
  AudioTrackDto,
  LibraryDto,
  SubtitleTrackDto,
  VideoSummaryDto,
} from '../api/types'
import { formatPlaybackClockMs } from '../player/playbackTime'
import { formatVideoResolutionLabel } from '../player/playbackMeta'

export function formatDurationShort(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined || ms <= 0) {
    return null
  }
  const totalMinutes = Math.round(ms / 60_000)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours > 0 && minutes > 0) {
    return `${hours}h ${minutes}m`
  }
  if (hours > 0) {
    return `${hours}h`
  }
  return `${minutes}m`
}

export function formatVideoCodecLabel(codec: string | null | undefined): string | null {
  if (codec === null || codec === undefined || codec.trim() === '') {
    return null
  }
  const normalized = codec.trim().toLowerCase()
  if (normalized === 'h264' || normalized === 'avc') {
    return 'H.264'
  }
  if (normalized === 'hevc' || normalized === 'h265') {
    return 'H.265'
  }
  return codec.trim().toUpperCase()
}

export function formatStreamLanguage(language: string | null | undefined): string | null {
  if (language === null || language === undefined || language.trim() === '') {
    return null
  }
  const code = language.trim().toLowerCase()
  if (code === 'eng' || code.startsWith('en')) {
    return 'English'
  }
  if (code === 'ell' || code === 'el' || code.startsWith('el')) {
    return 'Greek'
  }
  return language.trim()
}

export function formatAudioSurroundLayout(
  channels: number | null | undefined,
): string | null {
  if (channels === null || channels === undefined || channels <= 0) {
    return null
  }
  switch (channels) {
    case 1:
      return '1.0'
    case 2:
      return '2.0'
    case 6:
      return '5.1'
    case 8:
      return '7.1'
    default:
      return `${channels}.0`
  }
}

export function formatAudioChannelCount(
  channels: number | null | undefined,
): string | null {
  if (channels === null || channels === undefined || channels <= 0) {
    return null
  }
  return `${channels} ch`
}

export function formatAudioChipLabel(
  track: Pick<AudioTrackDto, 'codec' | 'channels'>,
): string | null {
  const layout = formatAudioSurroundLayout(track.channels)
  const codec = formatVideoCodecLabel(track.codec)
  if (codec !== null && layout !== null) {
    return `${codec} ${layout}`
  }
  if (codec !== null) {
    return codec
  }
  return layout
}

export function formatMovieHeaderMeta(
  year: number | null | undefined,
  durationMs: number | null | undefined,
): string {
  const parts: string[] = []
  if (year !== null && year !== undefined) {
    parts.push(String(year))
  }
  const runtime = formatDurationShort(durationMs)
  if (runtime !== null) {
    parts.push(runtime)
  }
  return parts.join(' · ')
}

export function formatMovieDetailChips(
  video: VideoSummaryDto | null | undefined,
  primaryAudio: AudioTrackDto | null | undefined,
): string[] {
  const chips: string[] = []
  const resolution = formatVideoResolutionLabel(video?.height ?? null)
  if (resolution !== null) {
    chips.push(resolution)
  }
  const videoCodec = formatVideoCodecLabel(video?.codec)
  if (videoCodec !== null) {
    chips.push(videoCodec)
  }
  if (primaryAudio !== undefined && primaryAudio !== null) {
    const audioChip = formatAudioChipLabel(primaryAudio)
    if (audioChip !== null) {
      chips.push(audioChip)
    }
  }
  return chips
}

export function formatVideoFileLine(video: VideoSummaryDto | null | undefined): string | null {
  if (video === null || video === undefined) {
    return null
  }
  const codec = formatVideoCodecLabel(video.codec)
  const hasWidth = video.width !== null && video.width !== undefined && video.width > 0
  const hasHeight = video.height !== null && video.height !== undefined && video.height > 0
  if (codec !== null && hasWidth && hasHeight) {
    return `${codec} · ${video.width}×${video.height}`
  }
  if (codec !== null) {
    return codec
  }
  if (hasWidth && hasHeight) {
    return `${video.width}×${video.height}`
  }
  return null
}

export function formatAudioFileLine(track: AudioTrackDto | null | undefined): string | null {
  if (track === null || track === undefined) {
    return null
  }
  const parts: string[] = []
  const language = formatStreamLanguage(track.language)
  if (language !== null) {
    parts.push(language)
  }
  const codec = formatVideoCodecLabel(track.codec)
  if (codec !== null) {
    parts.push(codec)
  }
  const channels = formatAudioChannelCount(track.channels)
  if (channels !== null) {
    parts.push(channels)
  }
  if (parts.length === 0) {
    return null
  }
  return parts.join(' · ')
}

export function formatSubtitleLanguages(
  tracks: SubtitleTrackDto[] | null | undefined,
): string | null {
  if (tracks === null || tracks === undefined || tracks.length === 0) {
    return null
  }
  const labels = [
    ...new Set(
      tracks
        .map((track) => formatStreamLanguage(track.language))
        .filter((label): label is string => label !== null),
    ),
  ]
  if (labels.length === 0) {
    return null
  }
  return labels.join(', ')
}

export function shouldShowMovieResume(progressMs: number | null | undefined): boolean {
  return progressMs !== null && progressMs !== undefined && progressMs > 0
}

export function movieResumeButtonLabel(progressMs: number): string {
  return `Resume from ${formatPlaybackClockMs(progressMs)}`
}

export function resolveLibraryName(
  libraryId: string,
  libraries: LibraryDto[],
): string | null {
  const match = libraries.find((library) => library.id === libraryId)
  if (match === undefined) {
    return null
  }
  return match.name
}