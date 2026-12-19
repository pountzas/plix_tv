const CERT_SHA256_HEX_LEN = 64
const CERT_SHA256_RE = /^[0-9a-f]{64}$/

export function normalizeCertSha256(value: string): string {
  const hex = value.trim().toLowerCase()
  if (!CERT_SHA256_RE.test(hex)) {
    throw new Error('invalid certSha256')
  }
  return hex
}

export function certPinsMatch(expected: string, peer: string): boolean {
  return normalizeCertSha256(expected) === normalizeCertSha256(peer)
}

export function assertCertPinMatch(expected: string, peer: string): void {
  if (!certPinsMatch(expected, peer)) {
    throw new Error('certificate pin mismatch')
  }
}

export type CertPinDecision =
  | { ok: true; pin: string }
  | { ok: false; reason: 'mismatch' | 'pin_required' }

export function decideStoredCertPin(
  storedPin: string | null,
  peerPin: string,
  options: { trustOnFirstUse: boolean },
): CertPinDecision {
  const peer = normalizeCertSha256(peerPin)
  const trimmedStored = storedPin?.trim() ?? ''
  if (trimmedStored === '') {
    if (options.trustOnFirstUse) {
      return { ok: true, pin: peer }
    }
    return { ok: false, reason: 'pin_required' }
  }
  const stored = normalizeCertSha256(trimmedStored)
  if (stored !== peer) {
    return { ok: false, reason: 'mismatch' }
  }
  return { ok: true, pin: stored }
}

export const CERT_SHA256_LENGTH = CERT_SHA256_HEX_LEN