package tv.plix.player

import androidx.media3.common.C
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.exoplayer.ExoPlayer

fun directPlayTracksEnabled(streamUrl: String): Boolean =
    !streamUrl.contains("/transcode/") && !streamUrl.endsWith(".m3u8")

fun readAudioTracksFromMedia3(tracks: Tracks): List<PlayerAudioTrack> {
    val result = mutableListOf<PlayerAudioTrack>()
    var audioGroupIndex = 0
    for (group in tracks.groups) {
        if (group.type != C.TRACK_TYPE_AUDIO) {
            continue
        }
        for (trackIndex in 0 until group.length) {
            val format = group.getTrackFormat(trackIndex)
            val isDefault =
                (format.selectionFlags and C.SELECTION_FLAG_DEFAULT) != 0
            result.add(
                mapPlayerAudioTrack(
                    groupIndex = audioGroupIndex,
                    trackIndex = trackIndex,
                    language = format.language,
                    label = format.label,
                    channelCount = format.channelCount,
                    codecs = format.codecs,
                    isDefault = isDefault,
                ),
            )
        }
        audioGroupIndex += 1
    }
    return result
}

fun readSubtitleTracksFromMedia3(tracks: Tracks): List<PlayerSubtitleTrack> {
    val result = mutableListOf<PlayerSubtitleTrack>()
    var textGroupIndex = 0
    for (group in tracks.groups) {
        if (group.type != C.TRACK_TYPE_TEXT) {
            continue
        }
        for (trackIndex in 0 until group.length) {
            val format = group.getTrackFormat(trackIndex)
            val isDefault =
                (format.selectionFlags and C.SELECTION_FLAG_DEFAULT) != 0
            result.add(
                mapPlayerSubtitleTrack(
                    groupIndex = textGroupIndex,
                    trackIndex = trackIndex,
                    language = format.language,
                    label = format.label,
                    isDefault = isDefault,
                ),
            )
        }
        textGroupIndex += 1
    }
    return result
}

fun findSelectedAudioTrack(tracks: Tracks): PlayerAudioTrack? =
    readAudioTracksFromMedia3(tracks).find { track ->
        val parsed = parsePlayerTrackId(track.id) ?: return@find false
        val group = tracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.getOrNull(parsed.first)
            ?: return@find false
        group.isTrackSelected(parsed.second)
    }

fun findSelectedSubtitleTrack(tracks: Tracks): PlayerSubtitleTrack? =
    readSubtitleTracksFromMedia3(tracks).find { track ->
        val parsed = parsePlayerTrackId(track.id) ?: return@find false
        val group = tracks.groups.filter { it.type == C.TRACK_TYPE_TEXT }.getOrNull(parsed.first)
            ?: return@find false
        group.isTrackSelected(parsed.second)
    }

fun applyAudioTrackSelection(player: ExoPlayer, track: PlayerAudioTrack) {
    val parsed = parsePlayerTrackId(track.id) ?: return
    val group =
        player.currentTracks.groups
            .filter { it.type == C.TRACK_TYPE_AUDIO }
            .getOrNull(parsed.first)
            ?: return
    val override = TrackSelectionOverride(group.mediaTrackGroup, parsed.second)
    player.trackSelectionParameters =
        player.trackSelectionParameters
            .buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, false)
            .setOverrideForType(override)
            .build()
}

fun applySubtitleTrackSelection(player: ExoPlayer, track: PlayerSubtitleTrack?) {
    val builder = player.trackSelectionParameters.buildUpon().clearOverridesOfType(C.TRACK_TYPE_TEXT)
    if (track == null) {
        player.trackSelectionParameters =
            builder
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                .build()
        return
    }
    val parsed = parsePlayerTrackId(track.id) ?: return
    val group =
        player.currentTracks.groups
            .filter { it.type == C.TRACK_TYPE_TEXT }
            .getOrNull(parsed.first)
            ?: return
    val override = TrackSelectionOverride(group.mediaTrackGroup, parsed.second)
    player.trackSelectionParameters =
        builder
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setOverrideForType(override)
            .build()
}