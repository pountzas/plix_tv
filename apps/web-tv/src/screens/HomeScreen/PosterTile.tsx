import type { CSSProperties, ReactNode } from 'react'
import { focusedBoxShadow, plixColors, plixFocus } from '../../theme/tokens'
import { AuthenticatedPoster } from './AuthenticatedPoster'
import type { MoviePosterRequest } from './moviePosterRequest'
import type { SecureFetchInit } from '../../platform/types'
import {
  HOME_CARD_CAPTION_HEIGHT,
  HOME_POSTER_HEIGHT,
  HOME_POSTER_WIDTH,
} from './homeLayout'
import { plixSpacing } from '../../theme/tokens'

export type PosterTileProps = {
  focusId: string
  focused: boolean
  title: string
  subtitle?: string
  posterRequest: MoviePosterRequest | null
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  progressFraction?: number | null
  onActivate: () => void
}

const buttonStyle = (focused: boolean): CSSProperties => ({
  display: 'inline-block',
  verticalAlign: 'top',
  flexShrink: 0,
  boxSizing: 'border-box',
  marginRight: plixSpacing.md,
  marginBottom: plixSpacing.md,
  padding: 0,
  border: focused ? `${plixFocus.ringWidthPx}px solid ${plixFocus.ringColor}` : '2px solid transparent',
  borderRadius: plixFocus.cornerRadiusPx,
  background: 'transparent',
  transform: focused ? `scale(${plixFocus.scale})` : 'scale(1)',
  boxShadow: focused ? focusedBoxShadow() : 'none',
  cursor: 'default',
  width: HOME_POSTER_WIDTH,
})

export function PosterTile({
  focusId,
  focused,
  title,
  subtitle,
  posterRequest,
  secureFetch,
  progressFraction,
  onActivate,
}: PosterTileProps) {
  const caption: ReactNode = (
    <div
      style={{
        marginTop: plixSpacing.sm,
        color: plixColors.textPrimary,
        fontSize: 14,
        lineHeight: '18px',
        height: HOME_CARD_CAPTION_HEIGHT,
        overflow: 'hidden',
      }}
    >
      <div style={{ fontWeight: 600 }}>{title}</div>
      {subtitle != null && subtitle.length > 0 ? (
        <div style={{ color: plixColors.textSecondary, fontSize: 13 }}>{subtitle}</div>
      ) : null}
    </div>
  )

  return (
    <button
      type="button"
      data-focus-id={focusId}
      style={buttonStyle(focused)}
      tabIndex={focused ? 0 : -1}
      onClick={onActivate}
    >
      <AuthenticatedPoster
        request={posterRequest}
        secureFetch={secureFetch}
        alt={title}
        width={HOME_POSTER_WIDTH}
        height={HOME_POSTER_HEIGHT}
        progressFraction={progressFraction}
      />
      {caption}
    </button>
  )
}