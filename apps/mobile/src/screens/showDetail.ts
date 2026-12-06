import type { EpisodeDto } from '../api/types'

function formatEpisodeCountPart(
  episodeCount: number | undefined,
  expectedEpisodeCount: number | undefined,
): string {
  if (episodeCount === undefined) {
    return ''
  }
  if (
    expectedEpisodeCount !== undefined &&
    expectedEpisodeCount !== episodeCount
  ) {
    if (episodeCount === 1 && expectedEpisodeCount === 1) {
      return '1 episode'
    }
    return `${episodeCount}/${expectedEpisodeCount} episodes`
  }
  return episodeCount === 1 ? '1 episode' : `${episodeCount} episodes`
}

export function formatShowMeta(
  seasonCount: number | undefined,
  episodeCount: number | undefined,
  expectedEpisodeCount?: number,
): string {
  const seasonPart =
    seasonCount === undefined
      ? ''
      : seasonCount === 1
        ? '1 season'
        : `${seasonCount} seasons`
  const episodePart = formatEpisodeCountPart(episodeCount, expectedEpisodeCount)
  if (seasonPart === '' && episodePart === '') {
    return ''
  }
  if (seasonPart === '') {
    return episodePart
  }
  if (episodePart === '') {
    return seasonPart
  }
  return `${seasonPart} · ${episodePart}`
}

export function isEpisodePlayable(episode: EpisodeDto): boolean {
  return !episode.missing
}

export function episodeRowTitle(episode: EpisodeDto): string {
  const code = `S${episode.seasonNumber} E${episode.episodeNumber}`
  const title = episode.title?.trim()
  if (title == null || title === '') {
    return code
  }
  return `${code} ${title}`
}

export function episodeListHeading(episode: EpisodeDto): string {
  const title = episode.title?.trim()
  if (title == null || title === '') {
    return `${episode.episodeNumber}.`
  }
  return `${episode.episodeNumber}. ${title}`
}

export function episodeProgressTag(episode: EpisodeDto): 'Watched' | 'Resume' | null {
  if (episode.missing) {
    return null
  }
  if (episode.watched) {
    return 'Watched'
  }
  if (episode.progressMs > 0) {
    return 'Resume'
  }
  return null
}

export function episodeRowTag(
  episode: EpisodeDto,
): 'Missing' | 'Watched' | 'Resume' | null {
  if (episode.missing) {
    return 'Missing'
  }
  return episodeProgressTag(episode)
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
  const code = `S${episode.seasonNumber} · E${episode.episodeNumber}`
  const title = episode.title?.trim()
  if (title == null || title === '') {
    return `Resume ${code}`
  }
  return `Resume ${code} '${title}'`
}