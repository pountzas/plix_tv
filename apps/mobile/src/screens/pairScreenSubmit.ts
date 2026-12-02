import { PIN_LENGTH, isPinSubmitReady, normalizePinInput } from './pinInput'

export function canSubmitPairing(input: {
  submitting: boolean
  pin: string
  baseUrl: string
}): boolean {
  return (
    !input.submitting && isPinSubmitReady(input.pin) && input.baseUrl.trim().length > 0
  )
}

export function resolveDeviceNameForPairing(deviceName: string): string {
  const trimmed = deviceName.trim()
  return trimmed.length > 0 ? trimmed : 'Pixel'
}

export function pinEntryAccessibilityValue(pin: string): { text: string } {
  const count = normalizePinInput(pin).length
  return { text: `${count} of ${PIN_LENGTH} digits entered` }
}

export function pairButtonAccessibilityState(canSubmit: boolean): { disabled: boolean } {
  return { disabled: !canSubmit }
}