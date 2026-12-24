import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import type {
  ContinueWatchingItemDto,
  GreekFreeTvChannelDto,
  PlixClient,
} from '../api/types'
import {
  filterGreekFreeTvContinueWatching,
  greekFreeTvBrowseSubtitle,
  greekFreeTvContinueSectionSubtitle,
  greekFreeTvDetailPlaybackHint,
  greekFreeTvSectionLabel,
  OFFICIAL_PAGE_BADGE_LABEL,
  officialContinueEpisodeLine,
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
  distinctChannelCount,
  filterChipLabel,
  filterGreekFreeTvCatalog,
  greekFreeTvShowsHeading,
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
  catalogById,
  baseUrl,
  onPlay,
  onMarkWatched,
}: {
  items: ContinueWatchingItemDto[]
  catalogById: ReadonlyMap<string, GreekFreeTvChannelDto>
  baseUrl: string
  onPlay: (mediaId: string) => void
  onMarkWatched: (mediaId: string) => void
}) {
  if (items.length === 0) {
    return null
  }

  const continueHint = greekFreeTvContinueSectionSubtitle()

  return (
    <section className="greek-free-tv-continue" aria-label="Continue watching">
      <h2 className="greek-free-tv-continue__heading">Continue watching</h2>
      <p className="greek-free-tv-continue__subtitle">{continueHint}</p>
      <ul className="greek-free-tv-continue__list">
        {items.map((item) => {
          const catalogRow = catalogById.get(item.mediaId)
          const channelId = catalogRow?.channelId
          const playLabel =
            catalogRow != null
              ? officialPlayButtonLabel(
                  catalogRow.channelId,
                  catalogRow.officialPageUrl,
                )
              : 'Play in the system browser'
          const episodeLine = officialContinueEpisodeLine(item)
          return (
            <li key={item.mediaId}>
              <div className="greek-free-tv-continue__card">
                <div className="greek-free-tv-continue__poster-wrap">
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
                  {channelId != null ? (
                    <span className="greek-free-tv-continue__badge greek-free-tv-continue__badge--channel">
                      {channelChipLabel(channelId)}
                    </span>
                  ) : null}
                  <span className="greek-free-tv-continue__badge greek-free-tv-continue__badge--official">
                    {OFFICIAL_PAGE_BADGE_LABEL}
                  </span>
                </div>
                <p className="greek-free-tv-continue__title">{item.title}</p>
                {episodeLine != null ? (
                  <p className="greek-free-tv-continue__episode">{episodeLine}</p>
                ) : null}
                <div className="greek-free-tv-continue__actions">
                  <button type="button" onClick={() => { onPlay(item.mediaId); }}>
                    {playLabel}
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
          )
        })}
      </ul>
    </section>
  )
}

function GreekFreeTvTitleDetail({
  item,
  client,
  baseUrl,
  sectionBackLabel,
  onBack,
  onCatalogChange,
}: {
  item: GreekFreeTvChannelDto
  client: PlixClient
  baseUrl: string
  sectionBackLabel: string
  onBack: () => void
  onCatalogChange: () => void
}) {
  const [openFailure, setOpenFailure] = useState<OpenFailureState | null>(null)
  const [openedToast, setOpenedToast] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)
  const openedToastTimeoutRef = useRef<number | null>(null)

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

  const playLabel = officialPlayButtonLabel(
    item.channelId,
    item.officialPageUrl,
  )

  return (
    <section className="app-view greek-free-tv-detail" aria-label={item.title}>
      <header className="greek-free-tv-detail__header">
        <button type="button" className="greek-free-tv-detail__back" onClick={onBack}>
          {sectionBackLabel}
        </button>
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

      <div className="greek-free-tv-detail__hero">
        <GreekFreeTvPoster title={item.title} item={item} baseUrl={baseUrl} />
        <div className="greek-free-tv-detail__meta">
          <h1 className="greek-free-tv-detail__title">{item.title}</h1>
          <p className="greek-free-tv-detail__channel-line">
            {channelChipLabel(item.channelId)}
          </p>
          <button
            type="button"
            className="greek-free-tv-detail__play"
            onClick={() => { void playOfficial(); }}
          >
            {playLabel}
          </button>
          <p className="greek-free-tv-detail__hint">
            {greekFreeTvDetailPlaybackHint()}
          </p>
          <GreekFreeTvEpisodeActions
            playLabel={playLabel}
            watched={item.watched}
            onPlay={() => { void playOfficial(); }}
            onMarkWatched={() => { markWatchedMutation.mutate(); }}
            compact
          />
        </div>
      </div>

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
  compact = false,
}: {
  playLabel: string
  watched: boolean
  onPlay: () => void
  onMarkWatched: () => void
  compact?: boolean
}) {
  if (compact) {
    return !watched ? (
      <div className="greek-free-tv-episodes__actions greek-free-tv-episodes__actions--compact">
        <button type="button" onClick={onMarkWatched}>
          Mark as watched
        </button>
      </div>
    ) : null
  }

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

  const catalogById = useMemo(
    () => new Map(catalog.map((row) => [row.id, row])),
    [catalog],
  )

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
        sectionBackLabel={greekFreeTvSectionLabel(locale)}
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
        <p className="greek-free-tv-toolbar__subtitle">
          {greekFreeTvBrowseSubtitle()}
        </p>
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
            {filterChipLabel(chip)}
          </button>
        ))}
      </div>

      <GreekFreeTvContinueRow
        items={continueItems}
        catalogById={catalogById}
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

      {catalogQuery.isSuccess && visibleCatalog.length > 0 ? (
        <header className="greek-free-tv-shows__heading">
          <h2 className="greek-free-tv-shows__title">Shows</h2>
          <p className="greek-free-tv-shows__counts">
            {greekFreeTvShowsHeading(
              catalog.length,
              distinctChannelCount(catalog),
            )}
          </p>
        </header>
      ) : null}

      <ul className="shows-grid">
        {visibleCatalog.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              className="shows-grid__card greek-free-tv-catalog__card"
              aria-label={`Open ${row.title}`}
              onClick={() => { setSelectedId(row.id); }}
            >
              <span className="greek-free-tv-catalog__poster-wrap">
                <GreekFreeTvPoster title={row.title} item={row} baseUrl={baseUrl} />
                <span className="greek-free-tv-catalog__channel-badge">
                  {channelChipLabel(row.channelId)}
                </span>
              </span>
              <span className="shows-grid__title">{row.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}