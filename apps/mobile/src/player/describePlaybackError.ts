// fallow-ignore-next-line unused-type -- consumed by PlayerScreen error handling
export type PlaybackErrorKind =
  | 'file_not_found'
  | 'unsupported_codec'
  | 'network'
  | 'parental_blocked'
  | 'unknown'

export type DescribedPlaybackError = {
  kind: PlaybackErrorKind
  title: string
  body: string
  actionLabel?: string
}

const CODEC_REASONS = new Set([
  'unsupported-codec',
  'audio_codec_unsupported',
  'no_video_codec',
])

function defaultServerName(serverName: string | undefined): string {
  const trimmed = serverName?.trim()
  return trimmed !== undefined && trimmed !== '' ? trimmed : 'your PC'
}

function isCodecReason(reason: string): boolean {
  if (CODEC_REASONS.has(reason)) {
    return true
  }
  return reason.includes('codec')
}

export function describePlaybackError(
  reason: string,
  options?: { serverName?: string },
): DescribedPlaybackError {
  const serverName = defaultServerName(options?.serverName)

  if (reason === 'file_not_found') {
    return {
      kind: 'file_not_found',
      title: "This file isn't on the PC anymore",
      body: 'Rescan the library on your PC',
      actionLabel: 'Back to library',
    }
  }

  if (reason === 'network') {
    return {
      kind: 'network',
      title: `Can't reach ${serverName}`,
      body: `Check the PC is on, Plix TV is running in the tray, and you're on the same Wi-Fi`,
      actionLabel: 'Retry',
    }
  }

  if (reason === 'device_parental_blocked') {
    return {
      kind: 'parental_blocked',
      title: 'Not available on this device',
      body: 'This title is above the age limit set for this device.',
      actionLabel: 'Back to library',
    }
  }

  if (isCodecReason(reason)) {
    return {
      kind: 'unsupported_codec',
      title: 'This format needs conversion',
      body: 'Playback for this file on your phone is coming in a later update.',
      actionLabel: 'OK',
    }
  }

  return {
    kind: 'unknown',
    title: "Can't play this file",
    body: `Playback is unavailable (${reason}).`,
    actionLabel: 'Back to library',
  }
}