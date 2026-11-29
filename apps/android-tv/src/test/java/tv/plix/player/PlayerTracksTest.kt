package tv.plix.player

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue

class PlayerTracksTest {
    private val enTrack =
        PlayerAudioTrack(
            id = "a1",
            language = "en",
            label = "English",
            name = "English 5.1",
        )
    private val elTrack =
        PlayerAudioTrack(
            id = "a2",
            language = "ell",
            label = "Greek",
            name = "Greek stereo",
        )

    @Test
    fun formatAudioTrackButton_showsPlaceholderWhenNoneSelected() {
        assertEquals("Audio · —", formatAudioTrackButton(null))
    }

    @Test
    fun formatAudioTrackButton_showsLanguageAndSurroundHint() {
        assertEquals("Audio · EN 5.1", formatAudioTrackButton(enTrack))
    }

    @Test
    fun formatSubtitleTrackButton_showsOffWhenDisabled() {
        assertEquals("Subs · Off", formatSubtitleTrackButton(null))
    }

    @Test
    fun formatSubtitleTrackButton_showsLanguageWhenActive() {
        val sub = PlayerSubtitleTrack(id = "s1", language = "en", label = "English")
        assertEquals("Subs · EN", formatSubtitleTrackButton(sub))
    }

    @Test
    fun audioTrackMatchesLanguage_handlesIsoCodes() {
        assertTrue(audioTrackMatchesLanguage(enTrack, "en"))
        assertTrue(audioTrackMatchesLanguage(elTrack, "el"))
        assertTrue(audioTrackMatchesLanguage(elTrack, "ell"))
    }

    @Test
    fun pickPreferredAudioTrack_usesLanguageThenDefault() {
        val picked = pickPreferredAudioTrack(listOf(elTrack, enTrack), "en")
        assertEquals("a1", picked?.id)
        val tracks =
            listOf(
                elTrack.copy(isDefault = true),
                enTrack.copy(isDefault = false),
            )
        assertEquals("a2", pickPreferredAudioTrack(tracks, "de")?.id)
    }

    @Test
    fun pickPreferredSubtitleTrack_respectsOffMode() {
        val subs =
            listOf(
                PlayerSubtitleTrack(id = "s1", language = "en", label = "English"),
                PlayerSubtitleTrack(id = "s2", language = "ell", label = "Greek"),
            )
        assertNull(pickPreferredSubtitleTrack(subs, "off", "en"))
        assertEquals("s1", pickPreferredSubtitleTrack(subs, "en", "en")?.id)
    }

    @Test
    fun formatAudioPickerLabel_marksSelection() {
        assertTrue(formatAudioPickerLabel(enTrack, enTrack).contains("✓"))
        assertTrue(!formatAudioPickerLabel(enTrack, elTrack).contains("✓"))
        assertTrue(formatAudioPickerLabel(enTrack, enTrack).contains("English 5.1"))
    }

    @Test
    fun cycleAudioTrack_rotatesThroughTracks() {
        assertEquals(enTrack, cycleAudioTrack(listOf(enTrack, elTrack), null))
        assertEquals(elTrack, cycleAudioTrack(listOf(enTrack, elTrack), enTrack))
        assertEquals(enTrack, cycleAudioTrack(listOf(enTrack, elTrack), elTrack))
    }

    @Test
    fun cycleSubtitleTrack_turnsOffAfterLast() {
        val subs =
            listOf(
                PlayerSubtitleTrack(id = "s1", language = "en", label = "English"),
                PlayerSubtitleTrack(id = "s2", language = "ell", label = "Greek"),
            )
        assertEquals(subs[0], cycleSubtitleTrack(subs, null))
        assertEquals(subs[1], cycleSubtitleTrack(subs, subs[0]))
        assertNull(cycleSubtitleTrack(subs, subs[1]))
    }

    @Test
    fun mapPlayerAudioTrack_buildsSurroundFromChannelCount() {
        val mapped = mapPlayerAudioTrack(
            groupIndex = 0,
            trackIndex = 1,
            language = "en",
            label = "English",
            channelCount = 6,
            codecs = "eac3",
            isSelected = true,
        )
        assertEquals("g0:t1", mapped.id)
        assertEquals("Audio · EN 5.1", formatAudioTrackButton(mapped))
        assertTrue(mapped.name?.contains("5.1") == true)
    }

    @Test
    fun parsePlayerTrackId_roundTrips() {
        val id = playerTrackId(2, 5)
        assertEquals(2 to 5, parsePlayerTrackId(id))
    }
}