package tv.plix.player

import androidx.media3.common.C
import kotlin.test.Test
import kotlin.test.assertEquals

class Media3DurationTest {
    @Test
    fun coerceUnsetOrNegativeDurationToZero() {
        assertEquals(0L, coerceMediaDurationMs(C.TIME_UNSET))
        assertEquals(0L, coerceMediaDurationMs(-1L))
    }

    @Test
    fun coerceKnownDuration() {
        assertEquals(1_980_000L, coerceMediaDurationMs(1_980_000L))
    }
}