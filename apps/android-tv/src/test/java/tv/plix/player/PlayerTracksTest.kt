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
    fun formatAudioPickerLabel_marksSelectionByIdOnly() {
        assertTrue(formatAudioPickerLabel(enTrack, enTrack).contains("✓"))
        val sameLanguageDifferentId =
            enTrack.copy(id = "a99", label = enTrack.label, language = enTrack.language)
        assertTrue(!formatAudioPickerLabel(enTrack, sameLanguageDifferentId).contains("✓"))
        assertTrue(formatAudioPickerLabel(enTrack, enTrack).contains("English 5.1"))
    }

    @Test
    fun formatSubtitlePickerLabel_marksSelectionByIdOnly() {
        val sub = PlayerSubtitleTrack(id = "s1", language = "en", label = "English")
        val other = sub.copy(id = "s2")
        assertTrue(formatSubtitlePickerLabel(sub, sub).startsWith("✓"))
        assertTrue(!formatSubtitlePickerLabel(sub, other).startsWith("✓"))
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
        val mapped51 = mapPlayerAudioTrack(
            groupIndex = 0,
            trackIndex = 1,
            language = "en",
            label = "English",
            channelCount = 6,
            codecs = "eac3",
            isDefault = false,
        )
        assertEquals("g0:t1", mapped51.id)
        assertEquals("Audio · EN 5.1", formatAudioTrackButton(mapped51))
        assertTrue(mapped51.name?.contains("5.1") == true)
        val mapped71 =
            mapPlayerAudioTrack(
                groupIndex = 1,
                trackIndex = 0,
                language = "en",
                label = "English",
                channelCount = 8,
                codecs = null,
                isDefault = true,
            )
        assertTrue(mapped71.isDefault)
        assertTrue(mapped71.name?.contains("7.1") == true)
    }

    @Test
    fun parsePlayerTrackId_roundTrips() {
        val id = playerTrackId(2, 5)
        assertEquals(2 to 5, parsePlayerTrackId(id))
    }
}