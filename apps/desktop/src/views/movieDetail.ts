import type {
  AudioTrackDto,
  MovieDetailDto,
  SubtitleTrackDto,
  VideoSummaryDto,
} from '../api/types'
import { formatPlaybackClockMs } from '../lib/playbackTime'
import { formatVideoResolutionLabel } from '../lib/playbackMeta'

export function formatMediaDurationMs(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined || ms <= 0) {
    return null
  }
  const totalMinutes = Math.max(1, Math.round(ms / 60_000))
  if (totalMinutes < 60) {
    return `${totalMinutes}m`
  }
  const hours = Math.floor(totalMinutes / 60)
  const restMinutes = totalMinutes % 60
  if (restMinutes === 0) {
    return `${hours}h`
  }
  return `${hours}h ${restMinutes}m`
}

export function formatMovieMeta(
  year: number | null | undefined,
  durationMs: number | null | undefined,
  libraryName: string | null | undefined,
): string {
  const parts: string[] = []
  if (year != null) {
    parts.push(String(year))
  }
  const duration = formatMediaDurationMs(durationMs)
  if (duration != null) {
    parts.push(duration)
  }
  const library = libraryName?.trim()
  if (library != null && library !== '') {
    parts.push(library)
  }
  return parts.join(' · ')
}

export function formatVideoCodecLabel(
  codec: string | null | undefined,
): string | null {
  if (codec == null) {
    return null
  }
  const normalized = codec.trim().toLowerCase()
  if (normalized === '') {
    return null
  }
  if (normalized === 'h264' || normalized === 'avc1') {
    return 'H.264'
  }
  if (normalized === 'hevc' || normalized === 'h265') {
    return 'HEVC'
  }
  return codec.trim().toUpperCase()
}

export function formatSurroundFromChannels(
  channels: number | null | undefined,
): string | null {
  if (channels == null || channels <= 0) {
    return null
  }
  if (channels === 6) {
    return '5.1'
  }
  if (channels === 8) {
    return '7.1'
  }
  if (channels === 2) {
    return '2.0'
  }
  return String(channels)
}

export function formatAudioTrackChip(track: AudioTrackDto): string | null {
  const codec = formatVideoCodecLabel(track.codec)
  if (codec == null) {
    return null
  }
  const surround = formatSurroundFromChannels(track.channels)
  return surround != null ? `${codec} ${surround}` : codec
}

export function movieMediaChips(movie: MovieDetailDto): string[] {
  const chips: string[] = []
  const resolution = formatVideoResolutionLabel(movie.video?.height ?? null)
  if (resolution != null) {
    chips.push(resolution)
  }
  const videoCodec = formatVideoCodecLabel(movie.video?.codec)
  if (videoCodec != null) {
    chips.push(videoCodec)
  }
  const firstAudio = movie.audioTracks.at(0)
  if (firstAudio !== undefined) {
    const audioChip = formatAudioTrackChip(firstAudio)
    if (audioChip != null) {
      chips.push(audioChip)
    }
  }
  return chips
}

export function canResumeMovie(movie: MovieDetailDto): boolean {
  return (movie.progressMs ?? 0) > 0 && !movie.watched
}

export function resumeMovieButtonLabel(progressMs: number): string {
  return `Resume from ${formatPlaybackClockMs(progressMs)}`
}

export function formatFileVideoLine(video: VideoSummaryDto | null | undefined): string | null {
  if (video == null) {
    return null
  }
  const parts: string[] = []
  const codec = formatVideoCodecLabel(video.codec)
  if (codec != null) {
    parts.push(codec)
  }
  if (video.width != null && video.height != null) {
    parts.push(`${video.width}×${video.height}`)
  } else {
    const resolution = formatVideoResolutionLabel(video.height)
    if (resolution != null) {
      parts.push(resolution)
    }
  }
  return parts.length === 0 ? null : parts.join(' · ')
}

function formatTrackLanguage(language: string | null | undefined): string {
  if (language == null || language.trim() === '') {
    return 'Unknown'
  }
  const normalized = language.trim().toLowerCase()
  if (normalized === 'eng' || normalized.startsWith('en')) {
    return 'English'
  }
  if (normalized === 'ell' || normalized === 'el' || normalized.startsWith('el')) {
    return 'Greek'
  }
  return language.trim()
}

export function formatFileAudioLines(tracks: AudioTrackDto[]): string[] {
  return tracks
    .map((track) => {
      const codec = formatVideoCodecLabel(track.codec)
      const surround = formatSurroundFromChannels(track.channels)
      const codecPart =
        codec != null && surround != null
          ? `${codec} ${surround}`
          : codec ?? surround
      const language = formatTrackLanguage(track.language)
      if (codecPart == null) {
        return language
      }
      return `${language} · ${codecPart}`
    })
    .filter((line) => line !== '')
}

export function formatFileSubtitleLines(tracks: SubtitleTrackDto[]): string[] {
  if (tracks.length === 0) {
    return []
  }
  return tracks.map((track) => formatTrackLanguage(track.language))
}

export function movieFilePath(movie: MovieDetailDto): string {
  const path = movie.path?.trim()
  if (path != null && path !== '') {
    return path
  }
  return movie.fileName
}