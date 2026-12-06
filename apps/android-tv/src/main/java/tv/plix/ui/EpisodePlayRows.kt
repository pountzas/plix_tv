package tv.plix.ui

import tv.plix.api.EpisodeDto

data class EpisodePlayRow(
    val mediaId: String,
    val mediaKind: String,
    val seasonNumber: Int,
    val label: String,
    val progressTag: String? = null,
    val startPositionMs: Long = 0L,
    val missing: Boolean = false,
)

fun shouldRequestPlayback(row: EpisodePlayRow): Boolean = !row.missing

data class SeasonSection(
    val seasonNumber: Int,
    val heading: String,
    val episodes: List<EpisodePlayRow>,
)

fun episodePlayRows(episodes: List<EpisodeDto>): List<EpisodePlayRow> =
    episodes.map { episode ->
        EpisodePlayRow(
            mediaId = episode.id,
            mediaKind = "episode",
            seasonNumber = episode.seasonNumber,
            label = episodeRowTitle(episode),
            progressTag =
                when {
                    episode.missing -> "Missing"
                    else -> episodeProgressTag(episode)
                },
            startPositionMs =
                if (episode.missing) {
                    0L
                } else {
                    episodeStartPositionMs(episode, fromStart = false)
                },
            missing = episode.missing,
        )
    }

fun seasonSections(episodes: List<EpisodeDto>): List<SeasonSection> {
    val sections = mutableListOf<SeasonSection>()
    for (row in episodePlayRows(episodes)) {
        val current = sections.lastOrNull()
        if (current == null || current.seasonNumber != row.seasonNumber) {
            sections.add(
                SeasonSection(
                    seasonNumber = row.seasonNumber,
                    heading = "Season ${row.seasonNumber}",
                    episodes = listOf(row),
                ),
            )
            continue
        }
        sections[sections.lastIndex] = current.copy(episodes = current.episodes + row)
    }
    return sections
}

