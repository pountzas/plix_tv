import type { CSSProperties } from 'react'
import { plixColors, plixSpacing } from '../../theme/tokens'
import { PosterTile } from './PosterTile'
import type { MediaRowItem } from './MediaRow'
import type { SecureFetchInit } from '../../platform/types'

export type PosterGridProps = {
  title: string
  items: MediaRowItem[]
  focusedId: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  emptyMessage: string
}

const headerStyle: CSSProperties = {
  marginTop: 0,
  marginBottom: plixSpacing.md,
  fontSize: 24,
  fontWeight: 600,
  color: plixColors.textPrimary,
}

export function PosterGrid({
  title,
  items,
  focusedId,
  secureFetch,
  emptyMessage,
}: PosterGridProps) {
  if (items.length === 0) {
    return (
      <p data-testid="home-grid-empty" style={{ color: plixColors.textSecondary, fontSize: 20 }}>
        {emptyMessage}
      </p>
    )
  }
  return (
    <section>
      <h2 style={headerStyle}>{title}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap' }}>
        {items.map((item) => (
          <PosterTile
            key={item.focusId}
            focusId={item.focusId}
            focused={focusedId === item.focusId}
            title={item.title}
            subtitle={item.subtitle}
            posterRequest={item.posterRequest}
            secureFetch={secureFetch}
            onActivate={item.onActivate}
          />
        ))}
      </div>
    </section>
  )
}