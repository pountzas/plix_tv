import type { CSSProperties } from 'react'
import { plixColors, plixSpacing } from '../../theme/tokens'
import { PosterTile } from './PosterTile'
import type { MoviePosterRequest } from './moviePosterRequest'
import type { SecureFetchInit } from '../../platform/types'

export type MediaRowItem = {
  focusId: string
  title: string
  subtitle?: string
  posterRequest: MoviePosterRequest | null
  progressFraction?: number | null
  onActivate: () => void
}

export type MediaRowProps = {
  title: string
  items: MediaRowItem[]
  focusedId: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
}

const headerStyle: CSSProperties = {
  margin: 0,
  marginBottom: plixSpacing.sm,
  fontSize: 22,
  fontWeight: 600,
  color: plixColors.textPrimary,
}

export function MediaRow({ title, items, focusedId, secureFetch }: MediaRowProps) {
  if (items.length === 0) {
    return null
  }
  return (
    <section style={{ marginBottom: plixSpacing.lg }}>
      <h2 style={headerStyle}>{title}</h2>
      <div
        style={{
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'nowrap',
          overflowX: 'auto',
          overflowY: 'hidden',
        }}
      >
        {items.map((item) => (
          <PosterTile
            key={item.focusId}
            focusId={item.focusId}
            focused={focusedId === item.focusId}
            title={item.title}
            subtitle={item.subtitle}
            posterRequest={item.posterRequest}
            secureFetch={secureFetch}
            progressFraction={item.progressFraction}
            onActivate={item.onActivate}
          />
        ))}
      </div>
    </section>
  )
}