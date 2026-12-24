import type { CSSProperties } from 'react'
import { focusedBoxShadow, plixColors, plixFocus } from '../theme/tokens'

export type FocusableTileProps = {
  id: string
  label: string
  focused: boolean
  onActivate: () => void
}

const baseStyle: CSSProperties = {
  display: 'inline-block',
  padding: '16px 24px',
  marginRight: 16,
  marginBottom: 16,
  backgroundColor: plixColors.surfaceRaised,
  color: plixColors.textPrimary,
  border: '2px solid transparent',
  borderRadius: plixFocus.cornerRadiusPx,
  cursor: 'default',
  transform: 'scale(1)',
  transition: 'transform 120ms ease, box-shadow 120ms ease, border-color 120ms ease',
}

export function FocusableTile({
  label,
  focused,
  onActivate,
}: FocusableTileProps) {
  const style: CSSProperties = focused
    ? {
        ...baseStyle,
        borderColor: plixFocus.ringColor,
        boxShadow: focusedBoxShadow(),
        transform: `scale(${plixFocus.scale})`,
      }
    : baseStyle

  return (
    <button
      type="button"
      style={style}
      tabIndex={focused ? 0 : -1}
      onClick={onActivate}
    >
      {label}
    </button>
  )
}