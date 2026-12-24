import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  ContinueWatchingItemDto,
  GreekFreeTvChannelDto,
  PlixClient,
} from '../api/types'
import {
  filterGreekFreeTvContinueWatching,
  greekFreeTvSectionLabel,
  officialPlayButtonLabel,
  shouldHideGreekFreeTvSection,
} from '../api/officialPagePlayback'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import { openExternalUrl } from '../lib/openExternalUrl'
import { openOfficialGreekTitle } from '../lib/openOfficialGreekTitle'
import { joinStreamUrl } from '../lib/urls'
import { showTitleInitials } from './showBrowse'
import {
  channelChipLabel,
  channelFiltersForCatalog,
  filterGreekFreeTvCatalog,
  type GreekFreeTvChannelFilter,
} from './greekFreeTvBrowse'
export type GreekFreeTvViewProps = {
  client: PlixClient
  baseUrl: string
}

type OpenFailureState = {
  url: string
  message: string
}

function OpenFailedAlert({
  failure,
  onRetry,
  onCopyError,
}: {
  failure: OpenFailureState
  onRetry: () => void
  onCopyError?: (message: string) => void
}) {
  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      onCopyError?.('Could not copy the link')
    }
  }

  return (
    <div className="greek-free-tv-open-failed" role="alert">
      <p>{failure.message}</p>
      <div className="greek-free-tv-open-failed__actions">
        <button type="button" onClick={onRetry}>
          Try again
        </button>
        <button
          type="button"
          onClick={() => { void copyLink(failure.url); }}
        >
          Copy link
        </button>
      </div>
    </div>
  )
}

function GreekFreeTvPoster({
  title,
  item,
  baseUrl,
}: {
  title: string
  item: GreekFreeTvChannelDto
  baseUrl: string
}) {
  const [failed, setFailed] = useState(false)
  const posterPath =
    item.posterImageId != null
      ? `/images/${encodeURIComponent(item.posterImageId)}`
      : null

  if (posterPath != null && !failed) {
    return (
      <img
        className="shows-grid__poster"
        src={joinStreamUrl(baseUrl, posterPath)}
        alt=""
        onError={() => { setFailed(true); }}
      />
    )
  }

  return (
    <div
      className="shows-grid__poster shows-grid__poster--initials"
      aria-hidden
    >
      {showTitleInitials(title)}
    </div>
  )
}

function GreekFreeTvContinueRow({
  items,
  baseUrl,
  onPlay,
  onMarkWatched,
}: {
  items: ContinueWatchingItemDto[]
  baseUrl: string
  onPlay: (mediaId: string) => void
  onMarkWatched: (mediaId: string) => void
}) {
  if (items.length === 0) {
    return null
  }

  return (
    <section className="greek-free-tv-continue" aria-label="Continue watching">
      <h2 className="greek-free-tv-continue__heading">Continue watching</h2>
      <ul className="greek-free-tv-continue__list">
        {items.map((item) => (
          <li key={item.mediaId}>
            <div className="greek-free-tv-continue__card">
              {item.posterUrl != null ? (
                <img
                  className="greek-free-tv-continue__poster"
                  src={joinStreamUrl(baseUrl, item.posterUrl)}
                  alt=""
                />
              ) : (
                <span
                  className="greek-free-tv-continue__poster greek-free-tv-continue__poster--initials"
                  aria-hidden
                >
                  {showTitleInitials(item.title)}
                </span>
              )}
              <p className="greek-free-tv-continue__title">{item.title}</p>
              <div className="greek-free-tv-continue__actions">
                <button type="button" onClick={() => { onPlay(item.mediaId); }}>
                  Play
                </button>
                <button
                  type="button"
                  className="greek-free-tv-continue__mark"
                  onClick={() => { onMarkWatched(item.mediaId); }}
                >
                  Mark as watched
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

function GreekFreeTvTitleDetail({
  item,
  client,
  baseUrl,
  onBack,
  onCatalogChange,
}: {
  item: GreekFreeTvChannelDto
  client: PlixClient
  baseUrl: string
  onBack: () => void
  onCatalogChange: () => void
}) {
  const [openFailure, setOpenFailure] = useState<OpenFailureState | null>(null)
  const [openedToast, setOpenedToast] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const openedToastTimeoutRef = useRef<ReturnType<typeof window.setTimeout> | null>(
    null,
  )

  useEffect(
    () => () => {
      if (openedToastTimeoutRef.current != null) {
        clearTimeout(openedToastTimeoutRef.current)
      }
    },
    [],
  )

  const markWatchedMutation = useMutation({
    mutationFn: async () => {
      await client.putOfficialPageProgress(item.id, { watched: true })
    },
    onSuccess: () => {
      onCatalogChange()
    },
  })

  async function playOfficial() {
    setOpenFailure(null)
    setCopyError(null)
    const result = await openOfficialGreekTitle({
      mediaId: item.id,
      officialPageUrl: item.officialPageUrl,
      recordOpened: async (mediaId) => {
        await client.putOfficialPageProgress(mediaId, { opened: true })
      },
      openUrl: openExternalUrl,
    })
    if (result.ok) {
      setOpenedToast(true)
      onCatalogChange()
      if (openedToastTimeoutRef.current != null) {
        clearTimeout(openedToastTimeoutRef.current)
      }
      openedToastTimeoutRef.current = window.setTimeout(() => {
        setOpenedToast(false)
        openedToastTimeoutRef.current = null
      }, 4000)
      return
    }
    setOpenFailure({
      url: result.url,
      message: result.message,
    })
  }

  const playLabel = officialPlayButtonLabel(item.channelId)

  return (
    <section className="app-view greek-free-tv-detail" aria-label={item.title}>
      <header className="greek-free-tv-detail__header">
        <button type="button" onClick={onBack}>
          Back
        </button>
        <h1>{item.title}</h1>
        <span className="greek-free-tv-detail__channel">
          {channelChipLabel(item.channelId)}
        </span>
      </header>

      {openFailure != null ? (
        <OpenFailedAlert
          failure={openFailure}
          onRetry={() => { void playOfficial(); }}
          onCopyError={setCopyError}
        />
      ) : null}
      {copyError != null ? (
        <p className="greek-free-tv-copy-error" role="status">
          {copyError}
        </p>
      ) : null}
      {markWatchedMutation.isError ? (
        <p className="greek-free-tv-mutation-error" role="alert">
          Could not update watched status
        </p>
      ) : null}

      <ul className="greek-free-tv-episodes">
        <li>
          <GreekFreeTvPoster title={item.title} item={item} baseUrl={baseUrl} />
          <div className="greek-free-tv-episodes__meta">
            <p>{item.title}</p>
            <GreekFreeTvEpisodeActions
              playLabel={playLabel}
              watched={item.watched}
              onPlay={() => { void playOfficial(); }}
              onMarkWatched={() => { markWatchedMutation.mutate(); }}
            />
          </div>
        </li>
      </ul>

      {openedToast ? (
        <div className="libraries-toast" role="status">
          Opened in your browser
        </div>
      ) : null}
    </section>
  )
}

function GreekFreeTvEpisodeActions({
  playLabel,
  watched,
  onPlay,
  onMarkWatched,
}: {
  playLabel: string
  watched: boolean
  onPlay: () => void
  onMarkWatched: () => void
}) {
  return (
    <div className="greek-free-tv-episodes__actions">
      <button type="button" onClick={onPlay}>
        {playLabel}
      </button>
      {!watched ? (
        <button type="button" onClick={onMarkWatched}>
          Mark as watched
        </button>
      ) : null}
    </div>
  )
}

export function GreekFreeTvView({ client, baseUrl }: GreekFreeTvViewProps) {
  const locale =
    typeof navigator !== 'undefined' ? navigator.language : undefined
  const watchRegion = useWatchOnPreferencesStore((state) => state.prefs.region)
  const [channelFilter, setChannelFilter] =
    useState<GreekFreeTvChannelFilter>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [browseOpenFailure, setBrowseOpenFailure] =
    useState<OpenFailureState | null>(null)
  const [continueOpenMediaId, setContinueOpenMediaId] = useState<string | null>(
    null,
  )
  const [continueMutationError, setContinueMutationError] = useState<
    string | null
  >(null)
  const queryClient = useQueryClient()

  const catalogQuery = useQuery({
    enabled: !shouldHideGreekFreeTvSection(watchRegion),
    queryKey: ['greek-free-tv-channels', watchRegion],
    queryFn: () => client.listGreekFreeTvChannels(watchRegion),
  })

  const continueQuery = useQuery({
    queryKey: ['continue-watching'],
    queryFn: () => client.getContinueWatching(),
  })

  const catalog = useMemo(
    () => catalogQuery.data ?? [],
    [catalogQuery.data],
  )
  const channelChips = useMemo(
    () => channelFiltersForCatalog(catalog),
    [catalog],
  )
  const visibleCatalog = useMemo(
    () => filterGreekFreeTvCatalog(catalog, channelFilter),
    [catalog, channelFilter],
  )
  const continueItems = useMemo(() => {
    const greekOnly = filterGreekFreeTvContinueWatching(
      continueQuery.data ?? [],
    )
    if (channelFilter === 'all') {
      return greekOnly
    }
    const allowedIds = new Set(
      catalog
        .filter((row) => row.channelId === channelFilter)
        .map((row) => row.id),
    )
    return greekOnly.filter((row) => allowedIds.has(row.mediaId))
  }, [continueQuery.data, channelFilter, catalog])

  const selectedItem =
    selectedId == null
      ? null
      : (catalog.find((row) => row.id === selectedId) ?? null)

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['greek-free-tv-channels'] })
    void queryClient.invalidateQueries({ queryKey: ['continue-watching'] })
  }

  const markContinueWatched = useMutation({
    mutationFn: async (mediaId: string) => {
      await client.putOfficialPageProgress(mediaId, { watched: true })
    },
    onMutate: () => {
      setContinueMutationError(null)
    },
    onSuccess: invalidate,
    onError: () => {
      setContinueMutationError('Could not update watched status')
    },
  })

  async function resumeContinue(mediaId: string) {
    const row = catalog.find((entry) => entry.id === mediaId)
    if (row == null) {
      setContinueOpenMediaId(mediaId)
      setBrowseOpenFailure({
        url: '',
        message: 'This title is no longer in the catalog',
      })
      return
    }
    setBrowseOpenFailure(null)
    setContinueOpenMediaId(mediaId)
    const result = await openOfficialGreekTitle({
      mediaId: row.id,
      officialPageUrl: row.officialPageUrl,
      recordOpened: async (id) => {
        await client.putOfficialPageProgress(id, { opened: true })
      },
      openUrl: openExternalUrl,
    })
    if (!result.ok) {
      setBrowseOpenFailure({
        url: result.url,
        message: result.message,
      })
      return
    }
    setContinueOpenMediaId(null)
    invalidate()
  }

  if (shouldHideGreekFreeTvSection(watchRegion)) {
    return null
  }

  if (selectedItem != null) {
    return (
      <GreekFreeTvTitleDetail
        item={selectedItem}
        client={client}
        baseUrl={baseUrl}
        onBack={() => { setSelectedId(null); }}
        onCatalogChange={invalidate}
      />
    )
  }

  const sectionTitle = greekFreeTvSectionLabel(locale)

  return (
    <section className="app-view" aria-label={sectionTitle}>
      <header className="greek-free-tv-toolbar">
        <h1>{sectionTitle}</h1>
      </header>

      {browseOpenFailure != null ? (
        <OpenFailedAlert
          failure={browseOpenFailure}
          onRetry={() => {
            if (continueOpenMediaId != null) {
              void resumeContinue(continueOpenMediaId)
            }
          }}
        />
      ) : null}
      {continueMutationError != null ? (
        <p className="greek-free-tv-mutation-error" role="alert">
          {continueMutationError}
        </p>
      ) : null}

      <div className="greek-free-tv-chips" role="toolbar" aria-label="Channels">
        {channelChips.map((chip) => (
          <button
            key={chip}
            type="button"
            className={
              channelFilter === chip
                ? 'greek-free-tv-chips__item greek-free-tv-chips__item--active'
                : 'greek-free-tv-chips__item'
            }
            aria-pressed={channelFilter === chip}
            onClick={() => { setChannelFilter(chip); }}
          >
            {chip === 'all' ? 'All' : channelChipLabel(chip)}
          </button>
        ))}
      </div>

      <GreekFreeTvContinueRow
        items={continueItems}
        baseUrl={baseUrl}
        onPlay={(mediaId) => { void resumeContinue(mediaId); }}
        onMarkWatched={(mediaId) => { markContinueWatched.mutate(mediaId); }}
      />

      {catalogQuery.isPending ? <p>Loading catalog…</p> : null}
      {catalogQuery.isError ? <p>Failed to load Greek free TV</p> : null}

      {catalogQuery.isSuccess && visibleCatalog.length === 0 ? (
        <p className="placeholder-copy">
          No titles yet. Add a Greek free TV library and refresh it.
        </p>
      ) : null}

      <ul className="shows-grid">
        {visibleCatalog.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="shows-grid__card"
              aria-label={`Open ${row.title}`}
              onClick={() => { setSelectedId(row.id); }}
            >
              <GreekFreeTvPoster title={row.title} item={row} baseUrl={baseUrl} />
              <span className="shows-grid__title">{row.title}</span>
              <span className="shows-grid__meta">
                {channelChipLabel(row.channelId)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}