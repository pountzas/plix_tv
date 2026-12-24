import type { FocusRect } from '../../focus/spatial'
import { PIN_PAD_KEY_IDS, type PinPadKeyId } from './pinPadKeys'

export type PairFocusId =
  | 'server-address'
  | 'device-name'
  | PinPadKeyId
  | 'pair-submit'
  | 'generated-name'
  | 'enter-pin-mode'

const PAD_POSITIONS: Record<PinPadKeyId, { x: number; y: number }> = {
  'pin-1': { x: 0, y: 0 },
  'pin-2': { x: 120, y: 0 },
  'pin-3': { x: 240, y: 0 },
  'pin-4': { x: 0, y: 96 },
  'pin-5': { x: 120, y: 96 },
  'pin-6': { x: 240, y: 96 },
  'pin-7': { x: 0, y: 192 },
  'pin-8': { x: 120, y: 192 },
  'pin-9': { x: 240, y: 192 },
  'pin-backspace': { x: 0, y: 288 },
  'pin-0': { x: 120, y: 288 },
}

const KEY_WIDTH = 104
const KEY_HEIGHT = 80

export function pairFocusNodes(): FocusRect[] {
  const nodes: FocusRect[] = [
    { id: 'server-address', x: 0, y: 0, width: 520, height: 64 },
    { id: 'device-name', x: 0, y: 88, width: 520, height: 64 },
  ]
  for (const keyId of PIN_PAD_KEY_IDS) {
    const position = PAD_POSITIONS[keyId]
    nodes.push({
      id: keyId,
      x: position.x,
      y: 240 + position.y,
      width: KEY_WIDTH,
      height: KEY_HEIGHT,
    })
  }
  nodes.push({ id: 'pair-submit', x: 0, y: 620, width: 200, height: 72 })
  nodes.push({ id: 'generated-name', x: 220, y: 620, width: 280, height: 72 })
  return nodes
}

export function isPinPadFocusId(id: PairFocusId): id is PinPadKeyId {
  return PIN_PAD_KEY_IDS.includes(id as PinPadKeyId)
}