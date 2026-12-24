import { assertCertPinMatch, decideStoredCertPin, normalizeCertSha256 } from './certPin'
import { PLIX_STORAGE_KEYS } from './storageKeys'
import type { PlatformStorage } from './types'

export function loadStoredCertPin(storage: PlatformStorage): string | null {
  const raw = storage.getItem(PLIX_STORAGE_KEYS.pairingCertSha256)
  if (raw === null || raw.trim() === '') {
    return null
  }
  return normalizeCertSha256(raw)
}

export function persistPairingCertPin(
  storage: PlatformStorage,
  input: {
    responseCertSha256: string
    observedPeerCertSha256: string
    trustOnFirstUse: boolean
  },
): void {
  const expected = normalizeCertSha256(input.responseCertSha256)
  const observed = normalizeCertSha256(input.observedPeerCertSha256)
  assertCertPinMatch(expected, observed)
  const stored = loadStoredCertPin(storage)
  const decision = decideStoredCertPin(stored, observed, {
    trustOnFirstUse: stored === null && input.trustOnFirstUse,
  })
  if (!decision.ok) {
    if (decision.reason === 'mismatch') {
      throw new Error('certificate pin mismatch')
    }
    throw new Error('certificate pin required')
  }
  storage.setItem(PLIX_STORAGE_KEYS.pairingCertSha256, decision.pin)
}

export function reconcilePairingCertPin(
  storage: PlatformStorage,
  input: {
    responseCertSha256: string
    observedPeerCertSha256: string
  },
): ReturnType<typeof decideStoredCertPin> {
  const expected = normalizeCertSha256(input.responseCertSha256)
  const observed = normalizeCertSha256(input.observedPeerCertSha256)
  assertCertPinMatch(expected, observed)
  const stored = loadStoredCertPin(storage)
  return decideStoredCertPin(stored, observed, { trustOnFirstUse: stored === null })
}