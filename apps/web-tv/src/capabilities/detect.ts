export type CapabilityReport = {
  video: string[]
  audio: string[]
  containers: string[]
}

export type CapabilityDetectors = {
  canPlayType?: (mime: string) => string
  isTypeSupported?: (mime: string) => boolean
  platformHints?: {
    hevc?: boolean
    ac3?: boolean
    eac3?: boolean
  }
}

const BASE_VIDEO = ['h264'] as const
const BASE_AUDIO = ['aac'] as const
const BASE_CONTAINERS = ['mp4', 'mpegts'] as const

function probeCanPlay(
  canPlayType: CapabilityDetectors['canPlayType'],
  mime: string,
): boolean {
  if (!canPlayType) {
    return false
  }
  const result = canPlayType(mime)
  return result === 'probably' || result === 'maybe'
}

function probeIsTypeSupported(
  isTypeSupported: CapabilityDetectors['isTypeSupported'],
  mime: string,
): boolean {
  return isTypeSupported ? isTypeSupported(mime) : false
}

function hevcSupported(detectors: CapabilityDetectors): boolean {
  if (detectors.platformHints?.hevc === true) {
    return true
  }
  if (
    probeCanPlay(detectors.canPlayType, 'video/mp4; codecs="hvc1"') ||
    probeCanPlay(detectors.canPlayType, 'video/mp4; codecs="hev1"')
  ) {
    return true
  }
  return (
    probeIsTypeSupported(detectors.isTypeSupported, 'video/mp4; codecs="hvc1"') ||
    probeIsTypeSupported(detectors.isTypeSupported, 'video/mp4; codecs="hev1"')
  )
}

function ac3Supported(detectors: CapabilityDetectors): boolean {
  if (detectors.platformHints?.ac3 === true) {
    return true
  }
  return (
    probeCanPlay(detectors.canPlayType, 'audio/mp4; codecs="ac-3"') ||
    probeIsTypeSupported(detectors.isTypeSupported, 'audio/mp4; codecs="ac-3"')
  )
}

function eac3Supported(detectors: CapabilityDetectors): boolean {
  if (detectors.platformHints?.eac3 === true) {
    return true
  }
  return (
    probeCanPlay(detectors.canPlayType, 'audio/mp4; codecs="ec-3"') ||
    probeIsTypeSupported(detectors.isTypeSupported, 'audio/mp4; codecs="ec-3"')
  )
}

export function detectCapabilities(
  detectors: CapabilityDetectors,
): CapabilityReport {
  const video: string[] = [...BASE_VIDEO]
  const audio: string[] = [...BASE_AUDIO]
  const containers: string[] = [...BASE_CONTAINERS]

  if (hevcSupported(detectors)) {
    video.push('hevc')
  }
  if (ac3Supported(detectors)) {
    audio.push('ac3')
  }
  if (eac3Supported(detectors)) {
    audio.push('eac3')
  }

  return { video, audio, containers }
}