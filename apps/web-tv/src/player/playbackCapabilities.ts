import type { ClientCapabilities } from '@plix/api'
import {
  detectCapabilities,
  type CapabilityDetectors,
} from '../capabilities/detect'

export function clientCapabilitiesForPlayback(
  detectors: CapabilityDetectors,
): ClientCapabilities {
  const report = detectCapabilities(detectors)
  return {
    video: [...report.video],
    audio: [...report.audio],
    containers: [...report.containers],
  }
}

export function browserPlaybackDetectors(): CapabilityDetectors {
  if (typeof document === 'undefined') {
    return {}
  }
  const video = document.createElement('video')
  return {
    canPlayType: video.canPlayType.bind(video),
  }
}