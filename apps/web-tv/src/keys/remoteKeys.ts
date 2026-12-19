export type RemotePlatform = 'tizen' | 'webos' | 'browser'

export type RemoteAction =
  | 'left'
  | 'up'
  | 'right'
  | 'down'
  | 'enter'
  | 'back'
  | 'play'
  | 'pause'
  | 'playPause'
  | 'stop'
  | 'rewind'
  | 'fastForward'
  | 'digit'

export type NonDigitRemoteAction = Exclude<RemoteAction, 'digit'>

export type DigitValue = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9

export type RemoteKeyEvent =
  | { action: NonDigitRemoteAction }
  | { action: 'digit'; digit: DigitValue }

const ARROW_CODES = {
  left: 37,
  up: 38,
  right: 39,
  down: 40,
} as const

const TIZEN_MEDIA: Partial<Record<number, NonDigitRemoteAction>> = {
  13: 'enter',
  19: 'pause',
  413: 'stop',
  415: 'play',
  412: 'rewind',
  417: 'fastForward',
  10252: 'playPause',
  10009: 'back',
}

const WEBOS_MEDIA: Partial<Record<number, NonDigitRemoteAction>> = {
  13: 'enter',
  19: 'pause',
  413: 'stop',
  415: 'play',
  412: 'rewind',
  417: 'fastForward',
  461: 'back',
}

function digitFromCode(keyCode: number): DigitValue | null {
  if (keyCode >= 48 && keyCode <= 57) {
    return (keyCode - 48) as DigitValue
  }
  return null
}

export function mapKeyCode(
  platform: RemotePlatform,
  keyCode: number,
): RemoteKeyEvent | null {
  const arrow = Object.entries(ARROW_CODES).find(([, code]) => code === keyCode)
  if (arrow) {
    return { action: arrow[0] as NonDigitRemoteAction }
  }

  const digit = digitFromCode(keyCode)
  if (digit !== null) {
    return { action: 'digit', digit }
  }

  if (platform === 'tizen') {
    const action = TIZEN_MEDIA[keyCode]
    return action !== undefined ? { action } : null
  }
  if (platform === 'webos') {
    const action = WEBOS_MEDIA[keyCode]
    return action !== undefined ? { action } : null
  }

  if (keyCode === 13) {
    return { action: 'enter' }
  }
  if (keyCode === 8 || keyCode === 27) {
    return { action: 'back' }
  }
  return null
}

/** Keys that must not be registered on Tizen (mandatory system keys). */
export const TIZEN_MANDATORY_KEY_CODES = [
  ARROW_CODES.left,
  ARROW_CODES.up,
  ARROW_CODES.right,
  ARROW_CODES.down,
  13,
  10009,
] as const