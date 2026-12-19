export const PAIRING_PIN_REJECTED_MESSAGE =
  'That PIN is wrong, expired, or was cleared after too many attempts. Check the desktop app and try again.'

export class PairingPinRejectedError extends Error {
  constructor() {
    super(PAIRING_PIN_REJECTED_MESSAGE)
    this.name = 'PairingPinRejectedError'
  }
}