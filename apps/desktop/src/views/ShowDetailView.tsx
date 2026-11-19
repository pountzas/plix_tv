import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { EpisodeDto, PlixClient } from '../api/types'
import { episodePlaybackRequest } from '../lib/playEpisode'
import { resolvePlayableUrl, type PlayOptions } from '../lib/playback'
import { joinStreamUrl } from '../lib/urls'
import { showTitleInitials } from './showBrowse'
import {
  episodeProgressTag,
  episodeRowTitle,
  episodesForSeason,
  findEpisodeById,
  firstEpisode,
  formatShowMeta,
  resumeButtonLabel,
} from './showDetail'

export type ShowDetailViewProps = {
  showId: string
  client: PlixClient
  baseUrl: string
  onBack: () => void
  onPlay?: (streamUrl: string, options?: PlayOptions) => void
}

function ShowDetailPoster({
  title,
  posterUrl,
  baseUrl,
}: {
  title: string
  posterUrl: string | null | undefined
  baseUrl: string
}) {
  const [posterFailed, setPosterFailed] = useState(false)

  if (posterUrl != null && !posterFailed) {
    return (
      <img
        className="show-detail__poster"
        src={joinStreamUrl(baseUrl, posterUrl)}
        alt={title}
        onError={() => setPosterFailed(true)}
      />
    )
  }

  return (
    <div
      className="show-detail__poster show-detail__poster--initials"
      aria-label={`${title} poster initials`}
    >
      {showTitleInitials(title)}
    </div>
  )
}

function EpisodeRow({
  episode,
  onPlay,
}: {
  episode: EpisodeDto
  onPlay: (episode: EpisodeDto) => void
}) {
  const tag = episodeProgressTag(episode)
  const title = episodeRowTitle(episode)
  return (
    <li className="show-detail__episode">
      <div className="show-detail__episode-main">
        <span className="show-detail__episode-title">{title}</span>
        {tag != null ? (
          <span
            className={
              tag === 'Watched'
                ? 'show-detail__tag show-detail__tag--watched'
                : 'show-detail__tag show-detail__tag--progress'
            }
          >
            {tag}
          </span>
        ) : null}
      </div>
      <button
        type="button"
        className="show-detail__play-episode"
        onClick={() => onPlay(episode)}
      >
        Play {title}
      </button>
    </li>
  )
}

export function ShowDetailView({
  showId,
  client,
  baseUrl,
  onBack,
  onPlay,
}: ShowDetailViewProps) {
  const showQuery = useQuery({
    queryKey: ['show', showId],
    queryFn: () => client.getShow(showId),
  })

  const episodesQuery = useQuery({
    queryKey: ['show-episodes', showId],
    queryFn: () => client.listShowEpisodes(showId),
  })

  const seasonNumbers = useMemo(() => {
    const seasons = showQuery.data?.seasons ?? []
    return seasons.map((season) => season.seasonNumber)
  }, [showQuery.data?.seasons])

  const [selectedSeason, setSelectedSeason] = useState<number | null>(null)
  const activeSeason =
    selectedSeason ?? seasonNumbers[0] ?? episodesQuery.data?.[0]?.seasonNumber ?? 1

  const visibleEpisodes = useMemo(
    () => episodesForSeason(episodesQuery.data ?? [], activeSeason),
    [episodesQuery.data, activeSeason],
  )

  const resumeEpisode = findEpisodeById(
    episodesQuery.data ?? [],
    showQuery.data?.resumeEpisodeId,
  )

  const playMutation = useMutation({
    mutationFn: async (input: { episode: EpisodeDto; fromStart: boolean }) => {
      const session = await client.createPlaybackSession(
        episodePlaybackRequest(input.episode.id),
      )
      return { session, episode: input.episode, fromStart: input.fromStart }
    },
    onSuccess: ({ session, episode, fromStart }) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        return
      }
      const positionMs =
        fromStart || episode.progressMs <= 0 ? undefined : episode.progressMs
      onPlay?.(
        absoluteUrl,
        positionMs == null ? undefined : { positionMs },
      )
    },
  })

  const playEpisode = (episode: EpisodeDto, fromStart = true) => {
    playMutation.mutate({ episode, fromStart: fromStart })
  }

  if (showQuery.isPending || episodesQuery.isPending) {
    return (
      <section className="app-view show-detail" aria-busy="true">
        <p>Loading show…</p>
      </section>
    )
  }

  if (showQuery.isError || episodesQuery.isError || showQuery.data == null) {
    return (
      <section className="app-view show-detail">
        <button type="button" className="shows-back" onClick={onBack}>
          Back to all shows
        </button>
        <p>Failed to load show</p>
      </section>
    )
  }

  const show = showQuery.data
  const startEpisode = firstEpisode(episodesQuery.data ?? [])

  return (
    <section className="app-view show-detail" aria-label={show.title}>
      <button type="button" className="shows-back" onClick={onBack}>
        Back to all shows
      </button>

      <header className="show-detail__header">
        <ShowDetailPoster
          title={show.title}
          posterUrl={show.posterUrl}
          baseUrl={baseUrl}
        />
        <div className="show-detail__heading">
          <h1>{show.title}</h1>
          <p className="show-detail__meta">
            {formatShowMeta(show.seasonCount, show.episodeCount)}
          </p>
          <div className="show-detail__actions">
            {resumeEpisode != null ? (
              <button
                type="button"
                className="show-detail__primary"
                onClick={() => playEpisode(resumeEpisode, false)}
              >
                {resumeButtonLabel(resumeEpisode)}
              </button>
            ) : null}
            {startEpisode != null ? (
              <button
                type="button"
                className="show-detail__secondary"
                onClick={() => playEpisode(startEpisode, true)}
              >
                Play from start
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {seasonNumbers.length > 0 ? (
        <div
          className="show-detail__season-tabs"
          role="tablist"
          aria-label="Seasons"
        >
          {seasonNumbers.map((seasonNumber) => (
            <button
              key={seasonNumber}
              type="button"
              role="tab"
              aria-selected={seasonNumber === activeSeason}
              className={
                seasonNumber === activeSeason
                  ? 'show-detail__season-tab show-detail__season-tab--active'
                  : 'show-detail__season-tab'
              }
              onClick={() => setSelectedSeason(seasonNumber)}
            >
              Season {seasonNumber}
            </button>
          ))}
        </div>
      ) : null}

      <ul className="show-detail__episodes">
        {visibleEpisodes.map((episode) => (
          <EpisodeRow
            key={episode.id}
            episode={episode}
            onPlay={(row) => playEpisode(row, true)}
          />
        ))}
      </ul>
    </section>
  )
}