import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { PlixClient, ShowDto } from '../api/types'
import { joinStreamUrl } from '../lib/urls'
import {
  browseShows,
  formatSeasonCount,
  showTitleInitials,
} from './showBrowse'

export type ShowsViewProps = {
  client: PlixClient
  baseUrl: string
}

function ShowPosterInitials({ title }: { title: string }) {
  return (
    <div
      className="shows-grid__poster shows-grid__poster--initials"
      aria-label={`${title} poster initials`}
    >
      {showTitleInitials(title)}
    </div>
  )
}

function ShowPoster({
  show,
  baseUrl,
}: {
  show: ShowDto
  baseUrl: string
}) {
  const [posterFailed, setPosterFailed] = useState(false)

  if (show.posterUrl != null && !posterFailed) {
    return (
      <img
        className="shows-grid__poster"
        src={joinStreamUrl(baseUrl, show.posterUrl)}
        alt={show.title}
        onError={() => setPosterFailed(true)}
      />
    )
  }

  return <ShowPosterInitials title={show.title} />
}

export function ShowsView({ client, baseUrl }: ShowsViewProps) {
  const [search, setSearch] = useState('')
  const [selectedShow, setSelectedShow] = useState<ShowDto | null>(null)

  const showsQuery = useQuery({
    queryKey: ['shows'],
    queryFn: () => client.listShows(),
  })

  const visibleShows = useMemo(
    () => browseShows(showsQuery.data ?? [], search),
    [showsQuery.data, search],
  )

  const totalShowCount = showsQuery.data?.length ?? 0
  const trimmedSearch = search.trim()

  if (selectedShow != null) {
    return (
      <section className="app-view" aria-label={selectedShow.title}>
        <button
          type="button"
          className="shows-back"
          onClick={() => setSelectedShow(null)}
        >
          Back to all shows
        </button>
        <h1>{selectedShow.title}</h1>
        <p className="placeholder-copy">
          Show detail with seasons and episodes is coming in a future update.
        </p>
      </section>
    )
  }

  return (
    <section className="app-view" aria-label="TV Shows">
      <header className="shows-toolbar">
        <div className="shows-toolbar__heading">
          <h1>All shows · {totalShowCount} · A–Z</h1>
          {trimmedSearch !== '' && showsQuery.isSuccess ? (
            <p className="shows-toolbar__matching">
              {visibleShows.length} matching
            </p>
          ) : null}
        </div>
        <label className="shows-search">
          Search shows
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      </header>

      {showsQuery.isPending ? <p>Loading shows…</p> : null}
      {showsQuery.isError ? <p>Failed to load shows</p> : null}

      {showsQuery.isSuccess && visibleShows.length === 0 ? (
        <p className="placeholder-copy">
          {trimmedSearch === ''
            ? 'No TV shows yet. Add a TV library and scan it.'
            : 'No shows match your search.'}
        </p>
      ) : null}

      <ul className="shows-grid">
        {visibleShows.map((show) => (
          <li key={show.id}>
            <button
              type="button"
              className="shows-grid__card"
              aria-label={`Open show ${show.title}`}
              onClick={() => setSelectedShow(show)}
            >
              <ShowPoster show={show} baseUrl={baseUrl} />
              <span className="shows-grid__title">{show.title}</span>
              <span className="shows-grid__meta">
                {formatSeasonCount(show.seasonCount)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}