export const PIN_LENGTH = 6

export function normalizePinInput(raw: string): string {
  const digits = raw.replace(/\D/g, '')
  return digits.slice(0, PIN_LENGTH)
}

export function isPinSubmitReady(pin: string): boolean {
  return pin.replace(/\D/g, '').length === PIN_LENGTH
}

export function pinBoxDigits(pin: string): string[] {
  const normalized = normalizePinInput(pin)
  return Array.from({ length: PIN_LENGTH }, (_, index) => normalized[index] ?? '')
}