package tv.plix.ui

import tv.plix.api.EpisodeDto
import tv.plix.api.SeasonSummaryDto

fun formatShowMeta(
    seasonCount: Int,
    onDiskEpisodeCount: Int,
    expectedEpisodeCount: Int = onDiskEpisodeCount,
): String {
    val seasonPart =
        when {
            seasonCount <= 0 -> ""
            seasonCount == 1 -> "1 season"
            else -> "$seasonCount seasons"
        }
    val effectiveExpected =
        if (expectedEpisodeCount > 0) {
            expectedEpisodeCount
        } else {
            onDiskEpisodeCount
        }
    val episodePart =
        when {
            onDiskEpisodeCount <= 0 && effectiveExpected <= 0 -> ""
            effectiveExpected > onDiskEpisodeCount ->
                formatEpisodeCountPair(onDiskEpisodeCount, effectiveExpected)
            onDiskEpisodeCount == 1 -> "1 episode"
            else -> "$onDiskEpisodeCount episodes"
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

private fun formatEpisodeCountPair(onDisk: Int, expected: Int): String {
    if (expected == 1) {
        return "$onDisk/1 episode"
    }
    return "$onDisk/$expected episodes"
}

fun seasonMissingCount(season: SeasonSummaryDto): Int {
    val expected =
        if (season.expectedEpisodeCount > 0) {
            season.expectedEpisodeCount
        } else {
            season.episodeCount
        }
    return (expected - season.episodeCount).coerceAtLeast(0)
}

fun seasonTabLabel(seasonNumber: Int, season: SeasonSummaryDto?): String {
    val missing = season?.let { seasonMissingCount(it) } ?: 0
    if (missing <= 0) {
        return "Season $seasonNumber"
    }
    val missingLabel = if (missing == 1) "1 missing" else "$missing missing"
    return "Season $seasonNumber\n$missingLabel"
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
    if (episode.missing) {
        return null
    }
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
    return episodes.find { it.id == episodeId && !it.missing }
}

fun firstEpisode(episodes: List<EpisodeDto>): EpisodeDto? =
    episodes
        .filter { !it.missing }
        .minWithOrNull(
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

fun seasonSummaryFor(
    seasons: List<SeasonSummaryDto>,
    seasonNumber: Int,
): SeasonSummaryDto? = seasons.find { it.seasonNumber == seasonNumber }

fun showExpectedEpisodeCount(
    detailExpected: Int?,
    showOnDiskEpisodeCount: Int,
    showExpectedEpisodeCount: Int,
): Int = detailExpected ?: showOnDiskEpisodeCount

fun episodeStartPositionMs(episode: EpisodeDto, fromStart: Boolean): Long {
    if (episode.missing || fromStart || episode.watched) {
        return 0L
    }
    return episode.progressMs.coerceAtLeast(0L)
}