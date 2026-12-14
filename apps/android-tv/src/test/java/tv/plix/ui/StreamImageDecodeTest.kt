package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class StreamImageDecodeTest {
    @Test
    fun calculateInSampleSize_scalesDownLargeSources() {
        assertEquals(1, calculateInSampleSize(100, 100, 148))
        assertEquals(16, calculateInSampleSize(4000, 3000, 148))
        assertEquals(32, calculateInSampleSize(8000, 6000, 148))
    }

    @Test
    fun exifOrientationToDegrees_mapsQuarterTurnTags() {
        assertEquals(90, exifOrientationToDegrees(6))
        assertEquals(180, exifOrientationToDegrees(3))
        assertEquals(270, exifOrientationToDegrees(8))
        assertEquals(0, exifOrientationToDegrees(1))
    }
}