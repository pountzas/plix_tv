import type { CapabilityReport } from '../../capabilities/detect'

export function formatPlaybackCapabilitiesSummary(report: CapabilityReport): string {
  return `Video: ${report.video.join(', ')} · Audio: ${report.audio.join(', ')} · Containers: ${report.containers.join(', ')}`
}