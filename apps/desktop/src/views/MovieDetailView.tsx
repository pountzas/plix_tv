import { useMutation, useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { MovieDetailDto, PlixClient, PlaybackSessionResponse } from '../api/types'
import type { PlayOptions } from '../lib/playback'
import { resolvePlayableUrl } from '../lib/playback'
import { joinStreamUrl } from '../lib/urls'
import { showTitleInitials } from './showBrowse'
import { WatchOnRow } from './WatchOnRow'
import {
  canResumeMovie,
  formatFileAudioLines,
  formatFileSubtitleLines,
  formatFileVideoLine,
  formatMovieMeta,
  movieFilePath,
  movieMediaChips,
  resumeMovieButtonLabel,
} from './movieDetail'
import { MovieVersionsSection } from './MovieVersionsSection'
import {
  pickDefaultMovieVersionId,
  resolvePickedVersionId,
  shouldShowMovieVersionsPicker,
} from './movieVersions'

export type MovieDetailViewProps = {
  movieId: string
  libraryName: string | null
  client: PlixClient
  baseUrl: string
  onBack: () => void
  onPlay?: (streamUrl: string, options?: PlayOptions) => void | Promise<void>
}

function playbackUnavailableMessage(session: PlaybackSessionResponse): string {
  const reason = session.reason?.trim()
  if (reason != null && reason !== '') {
    return reason
  }
  return 'Playback is unavailable for this movie'
}

function MovieDetailPoster({
  movie,
  baseUrl,
}: {
  movie: MovieDetailDto
  baseUrl: string
}) {
  const [posterFailed, setPosterFailed] = useState(false)

  if (movie.posterUrl != null && !posterFailed) {
    return (
      <img
        className="show-detail__poster"
        src={joinStreamUrl(baseUrl, movie.posterUrl)}
        alt={movie.title}
        onError={() => { setPosterFailed(true); }}
      />
    )
  }

  return (
    <div
      className="show-detail__poster show-detail__poster--initials"
      aria-label={`${movie.title} poster initials`}
    >
      {showTitleInitials(movie.title)}
    </div>
  )
}

export function MovieDetailView({
  movieId,
  libraryName,
  client,
  baseUrl,
  onBack,
  onPlay,
}: MovieDetailViewProps) {
  const [playbackError, setPlaybackError] = useState<string | null>(null)
  const [versionPick, setVersionPick] = useState<{
    movieId: string
    versionId: string
  } | null>(null)

  const movieQuery = useQuery({
    queryKey: ['movie', movieId],
    queryFn: () => client.getMovie(movieId),
  })

  const versionsQuery = useQuery({
    queryKey: ['movie', movieId, 'versions'],
    queryFn: () => client.listMovieVersions(movieId),
  })

  const versions = useMemo(
    () => versionsQuery.data ?? [],
    [versionsQuery.data],
  )
  const defaultVersionId = useMemo(
    () => pickDefaultMovieVersionId(versions),
    [versions],
  )

  const selectedVersionId = resolvePickedVersionId(versionPick, movieId, versions)

  const playbackMediaId = useMemo(() => {
    if (!shouldShowMovieVersionsPicker(versions)) {
      return movieId
    }
    return selectedVersionId ?? defaultVersionId ?? movieId
  }, [versions, selectedVersionId, defaultVersionId, movieId])

  const activeVersionId = playbackMediaId

  const playMutation = useMutation({
    mutationFn: async ({
      fromStart,
      mediaId,
    }: {
      fromStart: boolean
      mediaId: string
    }) => {
      const session = await client.createPlaybackSession({
        mediaId,
        mediaKind: 'movie',
      })
      return { session, fromStart }
    },
    onMutate: () => {
      setPlaybackError(null)
    },
    onError: () => {
      setPlaybackError('Could not start playback')
    },
    onSuccess: async ({ session, fromStart }) => {
      const absoluteUrl = resolvePlayableUrl(baseUrl, session)
      if (absoluteUrl == null) {
        setPlaybackError(playbackUnavailableMessage(session))
        return
      }
      const movie = movieQuery.data
      const progressMs = movie?.progressMs ?? 0
      const positionMs =
        fromStart || progressMs <= 0 ? undefined : progressMs
      try {
        await onPlay?.(
          absoluteUrl,
          positionMs == null ? undefined : { positionMs },
        )
      } catch {
        setPlaybackError('Could not start playback in the player')
      }
    },
  })

  const playPending = playMutation.isPending

  if (movieQuery.isPending) {
    return (
      <section className="app-view movie-detail" aria-busy="true">
        <p>Loading movie…</p>
      </section>
    )
  }

  if (movieQuery.isError) {
    return (
      <section className="app-view movie-detail">
        <button type="button" className="shows-back" onClick={onBack}>
          Back to all movies
        </button>
        <p>Failed to load movie</p>
      </section>
    )
  }

  const movie = movieQuery.data
  const chips = movieMediaChips(movie)
  const videoLine = formatFileVideoLine(movie.video)
  const audioLines = formatFileAudioLines(movie.audioTracks)
  const subtitleLines = formatFileSubtitleLines(movie.subtitleTracks)
  const showResume = canResumeMovie(movie)

  return (
    <section className="app-view movie-detail" aria-label={movie.title}>
      <button type="button" className="shows-back" onClick={onBack}>
        Back to all movies
      </button>

      {playbackError != null ? (
        <p className="show-detail__error" role="alert">
          {playbackError}
        </p>
      ) : null}

      <header className="show-detail__header">
        <MovieDetailPoster movie={movie} baseUrl={baseUrl} />
        <div className="show-detail__heading">
          <h1>{movie.title}</h1>
          <p className="show-detail__meta">
            {formatMovieMeta(movie.year, movie.durationMs, libraryName)}
          </p>
          {chips.length > 0 ? (
            <ul className="movie-detail__chips" aria-label="Stream details">
              {chips.map((chip) => (
                <li key={chip} className="movie-detail__chip">
                  {chip}
                </li>
              ))}
            </ul>
          ) : null}
          <div className="show-detail__actions">
            {showResume ? (
              <button
                type="button"
                className="show-detail__primary"
                disabled={playPending}
                onClick={() => {
                  playMutation.mutate({ fromStart: false, mediaId: playbackMediaId })
                }}
              >
                {resumeMovieButtonLabel(movie.progressMs ?? 0)}
              </button>
            ) : null}
            <button
              type="button"
              className="show-detail__secondary"
              disabled={playPending}
              onClick={() => {
                playMutation.mutate({ fromStart: true, mediaId: playbackMediaId })
              }}
            >
              Play from start
            </button>
          </div>
        </div>
      </header>

      <WatchOnRow
        catalog="movie"
        catalogId={movieId}
        client={client}
        baseUrl={baseUrl}
      />

      <div className="movie-detail__columns">
        <section className="movie-detail__card" aria-labelledby="movie-overview-heading">
          <h2 id="movie-overview-heading">Overview</h2>
          <p className="movie-detail__empty-copy">
            No overview yet … until metadata lookup arrives.
          </p>
        </section>

        <div className="movie-detail__aside">
          <section className="movie-detail__card" aria-labelledby="movie-file-heading">
            <h2 id="movie-file-heading">File</h2>
            <dl className="movie-detail__file-list">
              <div>
                <dt>Path</dt>
                <dd>{movieFilePath(movie)}</dd>
              </div>
              {videoLine != null ? (
                <div>
                  <dt>Video</dt>
                  <dd>{videoLine}</dd>
                </div>
              ) : null}
              {audioLines.length > 0 ? (
                <div>
                  <dt>Audio</dt>
                  <dd>
                    {audioLines.map((line) => (
                      <div key={line}>{line}</div>
                    ))}
                  </dd>
                </div>
              ) : null}
              <div>
                <dt>Subtitles</dt>
                <dd>
                  {subtitleLines.length === 0
                    ? 'None'
                    : subtitleLines.map((line) => <div key={line}>{line}</div>)}
                </dd>
              </div>
            </dl>
          </section>

          <MovieVersionsSection
            versions={versions}
            selectedId={activeVersionId}
            defaultId={defaultVersionId}
            onSelect={(versionId) => {
              setVersionPick({ movieId, versionId })
            }}
          />
        </div>
      </div>
    </section>
  )
}