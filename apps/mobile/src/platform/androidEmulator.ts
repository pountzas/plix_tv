import { Platform } from 'react-native'

type AndroidPlatformConstants = {
  Brand?: string
  Device?: string
  Fingerprint?: string
  Manufacturer?: string
  Model?: string
}

export function isAndroidEmulator(): boolean {
  if (Platform.OS !== 'android') {
    return false
  }
  const constants = Platform.constants as AndroidPlatformConstants
  const fingerprint = constants.Fingerprint ?? ''
  const model = constants.Model ?? ''
  const manufacturer = constants.Manufacturer ?? ''
  const brand = constants.Brand ?? ''
  const device = constants.Device ?? ''
  if (fingerprint.startsWith('generic') || fingerprint.startsWith('unknown')) {
    return true
  }
  if (
    model.includes('google_sdk') ||
    model.includes('Emulator') ||
    model.includes('Android SDK built for x86')
  ) {
    return true
  }
  if (manufacturer.includes('Genymotion')) {
    return true
  }
  if (brand.startsWith('generic') && device.startsWith('generic')) {
    return true
  }
  return false
}