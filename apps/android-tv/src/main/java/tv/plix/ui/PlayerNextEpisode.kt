package tv.plix.ui

import tv.plix.api.EpisodeDto

fun formatNextEpisodeButtonLabel(episode: EpisodeDto): String {
    val code = "E${episode.episodeNumber}"
    val title = episode.title?.trim().orEmpty()
    return if (title.isEmpty()) {
        "Next: $code"
    } else {
        "Next: $code '$title'"
    }
}

fun shouldShowNextEpisodeButton(nextEpisode: EpisodeDto?): Boolean = nextEpisode != null

fun nextEpisodeMediaRequest(episode: EpisodeDto): Pair<String, String> =
    episode.id to "episode"