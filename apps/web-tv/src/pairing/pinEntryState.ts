export const PIN_LENGTH = 6

export type PinEntryState = {
  digits: string
}

export function createPinEntryState(): PinEntryState {
  return { digits: '' }
}

export function pinIsComplete(state: PinEntryState): boolean {
  return state.digits.length === PIN_LENGTH
}

export function pinCanSubmit(state: PinEntryState): boolean {
  return pinIsComplete(state)
}

export function appendPinDigit(state: PinEntryState, char: string): PinEntryState {
  if (!/^\d$/.test(char) || state.digits.length >= PIN_LENGTH) {
    return state
  }
  return { digits: state.digits + char }
}

export function pinBackspace(state: PinEntryState): PinEntryState {
  if (state.digits.length === 0) {
    return state
  }
  return { digits: state.digits.slice(0, -1) }
}

export function clearPinEntry(state: PinEntryState): PinEntryState {
  if (state.digits.length === 0) {
    return state
  }
  return createPinEntryState()
}