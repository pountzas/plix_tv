import { createClient } from '@plix/api'
import type { ClientCapabilities, PairingCompleteResponse } from '@plix/api'
import { assertCertPinMatch, normalizeCertSha256 } from '../platform/certPin'
import { persistPairingCertPin } from '../platform/pairingCertPin'
import type { PlixPlatform } from '../platform/types'
import { PairingPinRejectedError } from './pairingErrors'
import { buildCompletePairingRequest } from './pairingRequest'
import { getReportedDeviceId, markDeviceCapabilitiesReported } from './reportedDevice'
import { saveStoredPairingSession } from './storedPairingSession'

function joinBaseUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

function resolveFetchUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === 'string') {
    return input
  }
  if (input instanceof URL) {
    return input.href
  }
  return input.url
}

function secureFetchAsFetch(
  secureFetch: PlixPlatform['secureFetch'],
): typeof fetch {
  return (input, init) => {
    const url = resolveFetchUrl(input)
    return secureFetch({ url, ...init })
  }
}

function observedPeerCertSha256(
  response: Response,
  payload: PairingCompleteResponse,
): string {
  const header = response.headers.get('x-plix-peer-cert-sha256')?.trim()
  if (header !== undefined && header.length > 0) {
    return normalizeCertSha256(header)
  }
  if (payload.certSha256 === undefined || payload.certSha256.trim().length === 0) {
    throw new Error('Pairing response missing certSha256')
  }
  return normalizeCertSha256(payload.certSha256)
}

type PairWithServerInput = {
  baseUrl: string
  pin: string
  deviceName: string
  secureFetch: PlixPlatform['secureFetch']
  storage: PlixPlatform['storage']
  capabilities: ClientCapabilities
  trustOnFirstUse?: boolean
  /** SHA-256 pin from phone QR push; must match observed peer cert before TOFU. */
  expectedPeerCertSha256?: string
}

export async function pairWithServer(input: PairWithServerInput): Promise<void> {
  const body = buildCompletePairingRequest(input.pin, input.deviceName)
  const response = await input.secureFetch({
    url: joinBaseUrl(input.baseUrl, '/api/pairing/complete'),
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })

  if (response.status === 401) {
    throw new PairingPinRejectedError()
  }
  if (!response.ok) {
    throw new Error(`Pairing failed (${response.status})`)
  }

  const payload = (await response.json()) as PairingCompleteResponse
  if (payload.deviceId.trim().length === 0 || payload.token.trim().length === 0) {
    throw new Error('Pairing response incomplete')
  }

  const observed = observedPeerCertSha256(response, payload)
  if (input.expectedPeerCertSha256 !== undefined) {
    assertCertPinMatch(
      normalizeCertSha256(input.expectedPeerCertSha256),
      observed,
    )
  }
  const responseCertForPin =
    input.expectedPeerCertSha256 ?? payload.certSha256 ?? observed
  persistPairingCertPin(input.storage, {
    responseCertSha256: responseCertForPin,
    observedPeerCertSha256: observed,
    trustOnFirstUse: input.trustOnFirstUse ?? true,
  })

  saveStoredPairingSession(input.storage, {
    baseUrl: input.baseUrl,
    token: payload.token,
    deviceId: payload.deviceId,
  })

  if (getReportedDeviceId() === payload.deviceId) {
    return
  }

  const fetchImpl = secureFetchAsFetch(input.secureFetch)
  const client = createClient({
    baseUrl: input.baseUrl,
    token: payload.token,
    fetchImpl,
  })

  try {
    await client.putDeviceCapabilities(payload.deviceId, input.capabilities)
    markDeviceCapabilitiesReported(payload.deviceId)
  } catch {
    // A failed capability report must not undo a successful pair.
  }
}