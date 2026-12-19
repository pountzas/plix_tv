let reportedDeviceId: string | null = null

export function getReportedDeviceId(): string | null {
  return reportedDeviceId
}

export function markDeviceCapabilitiesReported(deviceId: string): void {
  reportedDeviceId = deviceId
}

export function clearReportedDeviceId(): void {
  reportedDeviceId = null
}