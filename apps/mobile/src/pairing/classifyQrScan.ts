import {
  parseQrPairingJson,
  type QrPairingPayload,
  type ServerPinQrPayload,
  type TvSetupQrPayload,
} from '@plix/api'

export type ClassifiedQrScan =
  | { kind: 'tv-setup'; payload: TvSetupQrPayload }
  | { kind: 'server-pin'; payload: ServerPinQrPayload }

export function classifyQrScan(raw: string): ClassifiedQrScan | null {
  const payload: QrPairingPayload | null = parseQrPairingJson(raw)
  if (payload === null) {
    return null
  }
  if (payload.kind === 'tv-setup') {
    return { kind: 'tv-setup', payload }
  }
  return { kind: 'server-pin', payload }
}