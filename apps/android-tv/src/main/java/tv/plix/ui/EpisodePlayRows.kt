package tv.plix.ui

import tv.plix.api.EpisodeDto

data class EpisodePlayRow(
    val mediaId: String,
    val mediaKind: String,
    val seasonNumber: Int,
    val label: String,
)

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
            label = episodeLabel(episode),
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

private fun episodeLabel(episode: EpisodeDto): String {
    val code = "S${episode.seasonNumber} E${episode.episodeNumber}"
    val title = episode.title?.trim().orEmpty()
    if (title.isEmpty()) {
        return code
    }
    return "$code $title"
}
