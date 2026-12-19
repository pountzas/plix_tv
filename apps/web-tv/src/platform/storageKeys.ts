/** localStorage / wrapper storage keys (pairing screen writes baseUrl + token). */
export const PLIX_STORAGE_KEYS = {
  pairingBaseUrl: 'plix.pairing.baseUrl',
  pairingCertSha256: 'plix.pairing.certSha256',
  pairingToken: 'plix.pairing.token',
  pairingDeviceId: 'plix.pairing.deviceId',
  /** Removed from persistence; cleared on bootstrap to drop stale loopback ports. */
  legacyLanProxyBaseUrl: 'plix.lan.proxyBaseUrl',
} as const