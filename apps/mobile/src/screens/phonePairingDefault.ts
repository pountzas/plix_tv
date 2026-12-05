/** Emulator alias for the host loopback (Android SDK); correct port per #25. */
export const EMULATOR_LOOPBACK_BASE_URL = 'http://10.0.2.2:32400'

const LAN_EXAMPLE_PLACEHOLDER = 'http://192.168.0.1:32400'

export function resolveInitialPairingBaseUrl(input: {
  isAndroidEmulator: boolean
  browsePlixUrl: string | null
}): string {
  const discovered = input.browsePlixUrl?.trim()
  if (discovered) {
    return discovered
  }
  if (input.isAndroidEmulator) {
    return EMULATOR_LOOPBACK_BASE_URL
  }
  return ''
}

export function resolvePairingServerPlaceholder(isAndroidEmulator: boolean): string {
  return isAndroidEmulator ? EMULATOR_LOOPBACK_BASE_URL : LAN_EXAMPLE_PLACEHOLDER
}