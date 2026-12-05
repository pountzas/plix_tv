package tv.plix.ui

import tv.plix.api.EpisodeDto
import tv.plix.api.SeasonSummaryDto

fun formatShowMeta(seasonCount: Int, episodeCount: Int): String {
    val seasonPart =
        when {
            seasonCount <= 0 -> ""
            seasonCount == 1 -> "1 season"
            else -> "$seasonCount seasons"
        }
    val episodePart =
        when {
            episodeCount <= 0 -> ""
            episodeCount == 1 -> "1 episode"
            else -> "$episodeCount episodes"
        }
    if (seasonPart.isEmpty() && episodePart.isEmpty()) {
        return ""
    }
    if (seasonPart.isEmpty()) {
        return episodePart
    }
    if (episodePart.isEmpty()) {
        return seasonPart
    }
    return "$seasonPart · $episodePart"
}

fun episodeRowTitle(episode: EpisodeDto): String {
    val code = "S${episode.seasonNumber} E${episode.episodeNumber}"
    val title = episode.title?.trim().orEmpty()
    if (title.isEmpty()) {
        return code
    }
    return "$code $title"
}

fun episodeProgressTag(episode: EpisodeDto): String? {
    if (episode.watched) {
        return "Watched"
    }
    if (episode.progressMs <= 0L) {
        return null
    }
    val left = continueWatchingTimeLeftMs(episode.progressMs, episode.durationMs)
    return left?.let { "${formatPlaybackClock(it)} left" }
}

fun resumeButtonLabel(episode: EpisodeDto): String {
    val code = "S${episode.seasonNumber} · E${episode.episodeNumber}"
    val title = episode.title?.trim().orEmpty()
    if (title.isEmpty()) {
        return "Resume $code"
    }
    return "Resume $code '$title'"
}

fun episodesForSeason(episodes: List<EpisodeDto>, seasonNumber: Int): List<EpisodeDto> =
    episodes.filter { it.seasonNumber == seasonNumber }

fun findEpisodeById(
    episodes: List<EpisodeDto>,
    episodeId: String?,
): EpisodeDto? {
    if (episodeId.isNullOrBlank()) {
        return null
    }
    return episodes.find { it.id == episodeId }
}

fun firstEpisode(episodes: List<EpisodeDto>): EpisodeDto? =
    episodes.minWithOrNull(
        compareBy<EpisodeDto> { it.seasonNumber }.thenBy { it.episodeNumber },
    )

fun seasonNumbersFromShow(
    seasons: List<SeasonSummaryDto>,
    episodes: List<EpisodeDto>,
): List<Int> {
    if (seasons.isNotEmpty()) {
        return seasons.map { it.seasonNumber }
    }
    return episodes.map { it.seasonNumber }.distinct().sorted()
}

fun episodeStartPositionMs(episode: EpisodeDto, fromStart: Boolean): Long {
    if (fromStart || episode.watched) {
        return 0L
    }
    return episode.progressMs.coerceAtLeast(0L)
}