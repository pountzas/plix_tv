import type { CSSProperties } from 'react'
import { FocusableTile } from '../../components/FocusableTile'
import { plixSpacing } from '../../theme/tokens'
import type { PinPadKeyId } from './pinPadKeys'

const rowStyle: CSSProperties = {
  marginBottom: plixSpacing.sm,
}

const keyStyle: CSSProperties = {
  minWidth: 104,
  marginRight: plixSpacing.sm,
}

type PinPadProps = {
  focusedId: PinPadKeyId | null
  onDigit: (digit: string) => void
  onBackspace: () => void
}

export function PinPad({ focusedId, onDigit, onBackspace }: PinPadProps) {
  const renderKey = (id: PinPadKeyId, label: string, onActivate: () => void) => (
    <span key={id} style={keyStyle}>
      <FocusableTile
        id={id}
        label={label}
        focused={focusedId !== null && focusedId === id}
        onActivate={onActivate}
      />
    </span>
  )

  return (
    <div data-testid="pair-pin-pad">
      <div style={rowStyle}>
        {renderKey('pin-1', '1', () => {
          onDigit('1')
        })}
        {renderKey('pin-2', '2', () => {
          onDigit('2')
        })}
        {renderKey('pin-3', '3', () => {
          onDigit('3')
        })}
      </div>
      <div style={rowStyle}>
        {renderKey('pin-4', '4', () => {
          onDigit('4')
        })}
        {renderKey('pin-5', '5', () => {
          onDigit('5')
        })}
        {renderKey('pin-6', '6', () => {
          onDigit('6')
        })}
      </div>
      <div style={rowStyle}>
        {renderKey('pin-7', '7', () => {
          onDigit('7')
        })}
        {renderKey('pin-8', '8', () => {
          onDigit('8')
        })}
        {renderKey('pin-9', '9', () => {
          onDigit('9')
        })}
      </div>
      <div>
        {renderKey('pin-backspace', '⌫', onBackspace)}
        {renderKey('pin-0', '0', () => {
          onDigit('0')
        })}
      </div>
    </div>
  )
}