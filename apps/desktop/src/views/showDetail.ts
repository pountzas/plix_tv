import type { EpisodeDto } from '../api/types'
import { formatSeasonCount } from './showBrowse'

function formatEpisodeCountLabel(
  episodeCount: number,
  expectedEpisodeCount?: number,
): string {
  if (
    expectedEpisodeCount != null &&
    expectedEpisodeCount !== episodeCount
  ) {
    const noun = expectedEpisodeCount === 1 ? 'episode' : 'episodes'
    return `${episodeCount}/${expectedEpisodeCount} ${noun}`
  }
  return episodeCount === 1 ? '1 episode' : `${episodeCount} episodes`
}

export function formatShowMeta(
  seasonCount: number,
  episodeCount: number,
  expectedEpisodeCount?: number,
): string {
  return `${formatSeasonCount(seasonCount)} · ${formatEpisodeCountLabel(episodeCount, expectedEpisodeCount)}`
}

export function isPlayableEpisode(episode: EpisodeDto): boolean {
  return !episode.missing
}

export function episodeMissingReason(serverName: string): string {
  return `Not on ${serverName}, from TMDB`
}

export function episodeRowTitle(episode: EpisodeDto): string {
  const code = `S${episode.seasonNumber} E${episode.episodeNumber}`
  const title = episode.title?.trim()
  if (title == null || title === '') {
    return code
  }
  return `${code} ${title}`
}

function formatMinutesLeft(remainingMs: number): string {
  const minutes = Math.max(1, Math.floor(remainingMs / 60_000))
  if (minutes < 60) {
    return `${minutes}m`
  }
  const hours = Math.floor(minutes / 60)
  const restMinutes = minutes % 60
  if (restMinutes === 0) {
    return `${hours}h`
  }
  return `${hours}h ${restMinutes}m`
}

export function episodeProgressTag(episode: EpisodeDto): string | null {
  if (episode.missing) {
    return null
  }
  if (episode.watched) {
    return 'Watched'
  }
  if (episode.progressMs <= 0) {
    return null
  }
  if (episode.durationMs != null && episode.durationMs > episode.progressMs) {
    return `${formatMinutesLeft(episode.durationMs - episode.progressMs)} left`
  }
  return null
}

export function episodesForSeason(
  episodes: EpisodeDto[],
  seasonNumber: number,
): EpisodeDto[] {
  return episodes.filter((episode) => episode.seasonNumber === seasonNumber)
}

export function findEpisodeById(
  episodes: EpisodeDto[],
  episodeId: string | null | undefined,
): EpisodeDto | null {
  if (episodeId == null) {
    return null
  }
  const episode = episodes.find((row) => row.id === episodeId) ?? null
  if (episode?.missing) {
    return null
  }
  return episode
}

export function resumeButtonLabel(episode: EpisodeDto): string {
  return `Resume S${episode.seasonNumber} E${episode.episodeNumber}`
}

export function firstEpisode(episodes: EpisodeDto[]): EpisodeDto | null {
  const playable = episodes.filter((episode) => isPlayableEpisode(episode))
  if (playable.length === 0) {
    return null
  }
  return [...playable].sort((left, right) => {
    if (left.seasonNumber !== right.seasonNumber) {
      return left.seasonNumber - right.seasonNumber
    }
    return left.episodeNumber - right.episodeNumber
  })[0]
}