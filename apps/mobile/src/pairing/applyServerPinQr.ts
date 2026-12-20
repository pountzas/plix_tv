import { parseServerPinQrPayload, type ServerPinQrPayload } from '@plix/api'

export type ServerPinFormPatch = {
  baseUrl: string
  pin: string
}

export function applyServerPinQrScan(raw: string): ServerPinFormPatch | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw) as unknown
  } catch {
    return null
  }
  const payload: ServerPinQrPayload | null = parseServerPinQrPayload(parsed)
  if (payload === null) {
    return null
  }
  return { baseUrl: payload.baseUrl, pin: payload.pin }
}