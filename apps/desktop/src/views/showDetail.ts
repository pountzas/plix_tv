import type { EpisodeDto } from '../api/types'
import { formatSeasonCount } from './showBrowse'

export function formatShowMeta(
  seasonCount: number,
  episodeCount: number,
): string {
  const episodeLabel =
    episodeCount === 1 ? '1 episode' : `${episodeCount} episodes`
  return `${formatSeasonCount(seasonCount)} · ${episodeLabel}`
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
  if (episode.watched) {
    return 'Watched'
  }
  if (episode.progressMs <= 0) {
    return null
  }
  const durationMs = episode.durationMs ?? null
  if (durationMs != null && durationMs > episode.progressMs) {
    return `${formatMinutesLeft(durationMs - episode.progressMs)} left`
  }
  return 'In progress'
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
  return episodes.find((episode) => episode.id === episodeId) ?? null
}

export function resumeButtonLabel(episode: EpisodeDto): string {
  return `Resume S${episode.seasonNumber} E${episode.episodeNumber}`
}

export function firstEpisode(episodes: EpisodeDto[]): EpisodeDto | null {
  if (episodes.length === 0) {
    return null
  }
  return [...episodes].sort((left, right) => {
    if (left.seasonNumber !== right.seasonNumber) {
      return left.seasonNumber - right.seasonNumber
    }
    return left.episodeNumber - right.episodeNumber
  })[0]
}