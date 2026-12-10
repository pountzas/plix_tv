import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import type { PlixClient } from '../api/types'
import {
  openWatchHandoffInBrowser,
  resolveDesktopWatchHandoff,
} from '../lib/watchHandoff'
import { openExternalUrl } from '../lib/openExternalUrl'
import { joinStreamUrl } from '../lib/urls'
import { filterVisibleWatchProviders, justWatchLinkUrl } from './watchOnProviders'

export const TMDB_ATTRIBUTION =
  'This product uses the TMDB API but is not endorsed or certified by TMDB.'

type WatchOnRowProps = {
  catalog: 'movie' | 'show'
  catalogId: string
  client: PlixClient
  baseUrl: string
  openExternal?: (url: string) => Promise<void>
}

export function WatchOnRow({
  catalog,
  catalogId,
  client,
  baseUrl,
  openExternal = openExternalUrl,
}: WatchOnRowProps) {
  const prefs = useWatchOnPreferencesStore((state) => state.prefs)
  const [openError, setOpenError] = useState<string | null>(null)

  const watchQuery = useQuery({
    queryKey: ['watch-providers', catalog, catalogId, prefs.region],
    queryFn: () =>
      catalog === 'movie'
        ? client.getMovieWatchProviders(catalogId, prefs.region)
        : client.getShowWatchProviders(catalogId, prefs.region),
  })

  const visibleProviders = useMemo(() => {
    if (watchQuery.data == null) {
      return []
    }
    return filterVisibleWatchProviders(watchQuery.data.providers, prefs)
  }, [prefs, watchQuery.data])

  if (watchQuery.isPending || watchQuery.isError) {
    return null
  }

  if (visibleProviders.length === 0) {
    return null
  }

  const justWatchHref = justWatchLinkUrl(
    watchQuery.data.region,
    watchQuery.data.justwatchUrl,
  )

  const openProvider = async (providerId: number) => {
    setOpenError(null)
    const handoff = resolveDesktopWatchHandoff({
      providerId,
      tmdbWatchUrl: watchQuery.data.tmdbWatchUrl,
    })
    try {
      await openWatchHandoffInBrowser(handoff, openExternal)
    } catch {
      setOpenError('Could not open this service in your browser')
    }
  }

  const openJustWatch = async () => {
    setOpenError(null)
    try {
      await openExternal(justWatchHref)
    } catch {
      setOpenError('Could not open JustWatch in your browser')
    }
  }

  return (
    <section
      className="watch-on"
      aria-labelledby={`watch-on-${catalogId}-heading`}
    >
      <div className="watch-on__header">
        <h2 id={`watch-on-${catalogId}-heading`}>Watch on</h2>
        <a
          className="watch-on__justwatch"
          href={justWatchHref}
          onClick={(event) => {
            event.preventDefault()
            void openJustWatch()
          }}
        >
          JustWatch
        </a>
      </div>

      {openError != null ? (
        <p className="watch-on__error" role="alert">
          {openError}
        </p>
      ) : null}

      <ul className="watch-on__providers" aria-label="Streaming services">
        {visibleProviders.map((provider) => (
          <li key={provider.providerId}>
            <button
              type="button"
              className="watch-on__provider"
              aria-label={`Open ${provider.name} in your browser`}
              onClick={() => {
                void openProvider(provider.providerId)
              }}
            >
              {provider.logoUrl != null ? (
                <img
                  className="watch-on__logo"
                  src={joinStreamUrl(baseUrl, provider.logoUrl)}
                  alt=""
                />
              ) : (
                <span className="watch-on__logo-fallback">{provider.name}</span>
              )}
            </button>
          </li>
        ))}
      </ul>

      <p className="watch-on__attribution">{TMDB_ATTRIBUTION}</p>
    </section>
  )
}