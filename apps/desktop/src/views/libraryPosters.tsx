import { useState } from 'react'
import type { ContinueWatchingItemDto, MovieDto } from '../api/types'
import { joinStreamUrl } from '../lib/urls'
import { showTitleInitials } from './showBrowse'

function PosterInitials({
  title,
  className,
}: {
  title: string
  className: string
}) {
  return (
    <div className={className} aria-label={`${title} poster initials`}>
      {showTitleInitials(title)}
    </div>
  )
}

export function MoviePoster({
  movie,
  baseUrl,
}: {
  movie: MovieDto
  baseUrl: string
}) {
  const [posterFailed, setPosterFailed] = useState(false)

  if (movie.posterUrl != null && !posterFailed) {
    return (
      <img
        className="shows-grid__poster"
        src={joinStreamUrl(baseUrl, movie.posterUrl)}
        alt={movie.title}
        onError={() => setPosterFailed(true)}
      />
    )
  }

  return (
    <PosterInitials
      title={movie.title}
      className="shows-grid__poster shows-grid__poster--initials"
    />
  )
}

export function ContinuePoster({
  item,
  baseUrl,
}: {
  item: ContinueWatchingItemDto
  baseUrl: string
}) {
  const [posterFailed, setPosterFailed] = useState(false)
  const label =
    item.mediaKind === 'episode' ? item.showTitle ?? item.title : item.title

  if (item.posterUrl != null && !posterFailed) {
    return (
      <img
        className="library-continue__poster"
        src={joinStreamUrl(baseUrl, item.posterUrl)}
        alt={label}
        onError={() => setPosterFailed(true)}
      />
    )
  }

  return (
    <PosterInitials
      title={label}
      className="library-continue__poster shows-grid__poster--initials"
    />
  )
}