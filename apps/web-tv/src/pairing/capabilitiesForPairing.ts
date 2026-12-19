import type { ClientCapabilities } from '@plix/api'
import type { CapabilityReport } from '../capabilities/detect'

export function capabilitiesForPairing(report: CapabilityReport): ClientCapabilities {
  return {
    video: [...report.video],
    audio: [...report.audio],
    containers: [...report.containers],
  }
}