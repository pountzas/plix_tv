package tv.plix.player

data class PlayerAudioTrack(
    val id: String,
    val language: String,
    val label: String,
    val name: String? = null,
    val isDefault: Boolean = false,
)

data class PlayerSubtitleTrack(
    val id: String,
    val language: String,
    val label: String,
    val name: String? = null,
    val isDefault: Boolean = false,
)

private val SURROUND_PATTERN = Regex("""\b(\d\.\d)\b""", RegexOption.IGNORE_CASE)

fun playerTrackId(groupIndex: Int, trackIndex: Int): String = "g$groupIndex:t$trackIndex"

fun parsePlayerTrackId(id: String): Pair<Int, Int>? {
    val match =
        Regex("""^g(\d+):t(\d+)$""").matchEntire(id) ?: return null
    return match.groupValues[1].toInt() to match.groupValues[2].toInt()
}

private fun shortLanguageCode(language: String): String {
    val normalized = language.trim().lowercase()
    return when {
        normalized == "eng" || normalized.startsWith("en") -> "EN"
        normalized == "ell" || normalized == "el" || normalized.startsWith("el") -> "EL"
        normalized.length <= 3 -> normalized.uppercase()
        else -> normalized.take(2).uppercase()
    }
}

fun surroundHint(label: String, name: String?): String? {
    val haystack = "${name.orEmpty()} $label".trim()
    return SURROUND_PATTERN.find(haystack)?.groupValues?.get(1)
}

fun formatAudioTrackButton(track: PlayerAudioTrack?): String {
    if (track == null) {
        return "Audio · —"
    }
    val code = shortLanguageCode(track.language)
    val surround = surroundHint(track.label, track.name)
    return if (surround != null) "Audio · $code $surround" else "Audio · $code"
}

fun formatSubtitleTrackButton(track: PlayerSubtitleTrack?): String {
    if (track == null) {
        return "Subs · Off"
    }
    return "Subs · ${shortLanguageCode(track.language)}"
}

fun formatAudioPickerLabel(track: PlayerAudioTrack, selected: PlayerAudioTrack?): String {
    val title = track.name?.trim()?.takeIf { it.isNotEmpty() } ?: track.label
    val isSelected =
        selected != null &&
            (selected.id == track.id ||
                (selected.language == track.language && selected.label == track.label))
    return if (isSelected) "✓ $title" else title
}

fun formatSubtitlePickerLabel(track: PlayerSubtitleTrack, selected: PlayerSubtitleTrack?): String {
    val title = track.name?.trim()?.takeIf { it.isNotEmpty() } ?: track.label
    val isSelected =
        selected != null &&
            (selected.id == track.id ||
                (selected.language == track.language && selected.label == track.label))
    return if (isSelected) "✓ $title" else title
}

private fun normalizeLanguageToken(value: String): String = value.trim().lowercase()

fun audioTrackMatchesLanguage(track: PlayerAudioTrack, preferredLanguage: String): Boolean {
    val wanted = normalizeLanguageToken(preferredLanguage)
    val lang = normalizeLanguageToken(track.language)
    val label = normalizeLanguageToken(track.label)
    val name = normalizeLanguageToken(track.name.orEmpty())

    if (wanted == "english" || wanted == "en") {
        return lang.startsWith("en") || lang == "eng" || "english" in label || "english" in name
    }
    if (wanted == "greek" || wanted == "el" || wanted == "ell") {
        return lang == "ell" || lang == "el" || "greek" in label || "greek" in name
    }

    return lang == wanted ||
        lang.startsWith("$wanted-") ||
        wanted.startsWith("$lang-") ||
        wanted in label ||
        wanted in name
}

fun subtitleTrackMatchesLanguage(track: PlayerSubtitleTrack, preferredLanguage: String): Boolean =
    audioTrackMatchesLanguage(
        PlayerAudioTrack(id = track.id, language = track.language, label = track.label, name = track.name),
        preferredLanguage,
    )

fun pickPreferredAudioTrack(
    tracks: List<PlayerAudioTrack>,
    preferredLanguage: String,
): PlayerAudioTrack? {
    if (tracks.isEmpty()) {
        return null
    }
    tracks.find { audioTrackMatchesLanguage(it, preferredLanguage) }?.let { return it }
    tracks.find { it.isDefault }?.let { return it }
    return tracks.firstOrNull()
}

fun pickPreferredSubtitleTrack(
    tracks: List<PlayerSubtitleTrack>,
    subtitleMode: String,
    preferredLanguage: String,
): PlayerSubtitleTrack? {
    if (subtitleMode == "off") {
        return null
    }
    if (tracks.isEmpty()) {
        return null
    }
    val language = if (subtitleMode == "auto") preferredLanguage else subtitleMode
    tracks.find { subtitleTrackMatchesLanguage(it, language) }?.let { return it }
    tracks.find { it.isDefault }?.let { return it }
    return null
}

fun cycleAudioTrack(
    tracks: List<PlayerAudioTrack>,
    selected: PlayerAudioTrack?,
): PlayerAudioTrack? {
    if (tracks.isEmpty()) {
        return null
    }
    if (selected == null) {
        return tracks.first()
    }
    val index = tracks.indexOfFirst { it.id == selected.id }
    if (index < 0) {
        return tracks.first()
    }
    return tracks[(index + 1) % tracks.size]
}

fun cycleSubtitleTrack(
    tracks: List<PlayerSubtitleTrack>,
    selected: PlayerSubtitleTrack?,
): PlayerSubtitleTrack? {
    if (tracks.isEmpty()) {
        return null
    }
    if (selected == null) {
        return tracks.first()
    }
    val index = tracks.indexOfFirst { it.id == selected.id }
    if (index < 0) {
        return tracks.first()
    }
    if (index == tracks.lastIndex) {
        return null
    }
    return tracks[index + 1]
}

fun mapPlayerAudioTrack(
    groupIndex: Int,
    trackIndex: Int,
    language: String?,
    label: String?,
    channelCount: Int,
    codecs: String?,
    isSelected: Boolean,
): PlayerAudioTrack {
    val lang = language?.trim().takeUnless { it.isNullOrEmpty() } ?: "und"
    val baseLabel = label?.trim().takeUnless { it.isNullOrEmpty() } ?: lang
    val channelSuffix =
        when {
            channelCount >= 6 -> "5.1"
            channelCount == 2 -> "stereo"
            else -> null
        }
    val name =
        listOfNotNull(baseLabel, channelSuffix, codecs?.takeIf { it.isNotBlank() })
            .joinToString(" ")
            .takeIf { it.isNotEmpty() }
    return PlayerAudioTrack(
        id = playerTrackId(groupIndex, trackIndex),
        language = lang,
        label = baseLabel,
        name = name,
        isDefault = isSelected,
    )
}

fun mapPlayerSubtitleTrack(
    groupIndex: Int,
    trackIndex: Int,
    language: String?,
    label: String?,
    isSelected: Boolean,
): PlayerSubtitleTrack {
    val lang = language?.trim().takeUnless { it.isNullOrEmpty() } ?: "und"
    val baseLabel = label?.trim().takeUnless { it.isNullOrEmpty() } ?: lang
    return PlayerSubtitleTrack(
        id = playerTrackId(groupIndex, trackIndex),
        language = lang,
        label = baseLabel,
        name = baseLabel,
        isDefault = isSelected,
    )
}