import type { EpisodeDto, SeasonSummaryDto } from '@plix/api'
import { formatPlaybackClock } from '../HomeScreen/homeCopy'

function formatEpisodeCountPair(onDisk: number, expected: number): string {
  if (expected === 1) {
    return `${onDisk}/1 episode`
  }
  return `${onDisk}/${expected} episodes`
}

export function formatShowMeta(
  seasonCount: number,
  onDiskEpisodeCount: number,
  expectedEpisodeCount: number = onDiskEpisodeCount,
): string {
  const seasonPart =
    seasonCount <= 0
      ? ''
      : seasonCount === 1
        ? '1 season'
        : `${seasonCount} seasons`
  const effectiveExpected =
    expectedEpisodeCount > 0 ? expectedEpisodeCount : onDiskEpisodeCount
  let episodePart = ''
  if (onDiskEpisodeCount <= 0 && effectiveExpected <= 0) {
    episodePart = ''
  } else if (effectiveExpected > onDiskEpisodeCount) {
    episodePart = formatEpisodeCountPair(onDiskEpisodeCount, effectiveExpected)
  } else if (onDiskEpisodeCount === 1) {
    episodePart = '1 episode'
  } else {
    episodePart = `${onDiskEpisodeCount} episodes`
  }
  if (seasonPart.length === 0 && episodePart.length === 0) {
    return ''
  }
  if (seasonPart.length === 0) {
    return episodePart
  }
  if (episodePart.length === 0) {
    return seasonPart
  }
  return `${seasonPart} · ${episodePart}`
}

function seasonMissingCount(season: SeasonSummaryDto): number {
  const expected =
    season.expectedEpisodeCount > 0
      ? season.expectedEpisodeCount
      : season.episodeCount
  return Math.max(0, expected - season.episodeCount)
}

export function seasonTabLabel(
  seasonNumber: number,
  season: SeasonSummaryDto | null | undefined,
): string {
  const missing = season != null ? seasonMissingCount(season) : 0
  if (missing <= 0) {
    return `Season ${seasonNumber}`
  }
  const missingLabel = missing === 1 ? '1 missing' : `${missing} missing`
  return `Season ${seasonNumber}\n${missingLabel}`
}

export function episodeRowTitle(episode: EpisodeDto): string {
  const code = `S${episode.seasonNumber} E${episode.episodeNumber}`
  const title = episode.title?.trim() ?? ''
  if (title.length === 0) {
    return code
  }
  return `${code} ${title}`
}

function continueWatchingTimeLeftMs(
  positionMs: number,
  durationMs: number | null,
): number | null {
  if (durationMs == null || durationMs <= 0) {
    return null
  }
  return Math.max(0, durationMs - positionMs)
}

export function episodeProgressTag(episode: EpisodeDto): string | null {
  if (episode.missing) {
    return null
  }
  if (episode.watched) {
    return 'Watched'
  }
  const positionMs = episode.progressMs
  if (positionMs == null || positionMs <= 0) {
    if (episode.progressMode === 'opened') {
      return 'Continue'
    }
    return null
  }
  const left = continueWatchingTimeLeftMs(positionMs, episode.durationMs)
  if (left == null) {
    return null
  }
  return `${formatPlaybackClock(left)} left`
}

export function resumeButtonLabel(episode: EpisodeDto): string {
  const code = `S${episode.seasonNumber} · E${episode.episodeNumber}`
  const title = episode.title?.trim() ?? ''
  if (title.length === 0) {
    return `Resume ${code}`
  }
  return `Resume ${code} '${title}'`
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
  if (episodeId == null || episodeId.trim().length === 0) {
    return null
  }
  const episode = episodes.find((row) => row.id === episodeId) ?? null
  if (episode?.missing) {
    return null
  }
  return episode
}

export function firstEpisode(episodes: EpisodeDto[]): EpisodeDto | null {
  const playable = episodes.filter((episode) => !episode.missing)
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

export function seasonNumbersFromShow(
  seasons: SeasonSummaryDto[],
  episodes: EpisodeDto[],
): number[] {
  if (seasons.length > 0) {
    return seasons.map((season) => season.seasonNumber)
  }
  return [...new Set(episodes.map((episode) => episode.seasonNumber))].sort(
    (a, b) => a - b,
  )
}

export function seasonSummaryFor(
  seasons: SeasonSummaryDto[],
  seasonNumber: number,
): SeasonSummaryDto | undefined {
  return seasons.find((season) => season.seasonNumber === seasonNumber)
}

export function episodeStartPositionMs(
  episode: EpisodeDto,
  fromStart: boolean,
): number {
  if (episode.missing || fromStart || episode.watched) {
    return 0
  }
  return Math.max(0, episode.progressMs ?? 0)
}