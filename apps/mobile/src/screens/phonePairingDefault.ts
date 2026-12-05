/** Emulator alias for the host loopback (Android SDK); correct port per #25. */
export const EMULATOR_LOOPBACK_BASE_URL = 'http://10.0.2.2:32400'

const LAN_EXAMPLE_PLACEHOLDER = 'http://192.168.0.1:32400'

export function resolveInitialPairingBaseUrl(input: {
  isAndroidEmulator: boolean
  browsePlixUrl: string | null
  isDev?: boolean
}): string {
  const isDev = input.isDev ?? __DEV__
  const discovered = input.browsePlixUrl?.trim()
  if (discovered) {
    return discovered
  }
  if (input.isAndroidEmulator && isDev) {
    return EMULATOR_LOOPBACK_BASE_URL
  }
  return ''
}

export function resolvePairingServerPlaceholder(
  isAndroidEmulator: boolean,
  isDev: boolean = __DEV__,
): string {
  return isAndroidEmulator && isDev ? EMULATOR_LOOPBACK_BASE_URL : LAN_EXAMPLE_PLACEHOLDER
}