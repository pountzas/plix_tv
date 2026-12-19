function joinBaseUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export function buildDeviceEventsUrl(baseUrl: string, deviceId: string): string {
  return joinBaseUrl(baseUrl, `/api/devices/${encodeURIComponent(deviceId)}/events`)
}

export function buildDeviceEventsPollUrl(baseUrl: string, deviceId: string): string {
  return joinBaseUrl(
    baseUrl,
    `/api/devices/${encodeURIComponent(deviceId)}/events/poll`,
  )
}