package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class UpdateCheckScheduleLogicTest {
    @Test
    fun shouldCheckWhenNeverChecked() {
        val schedule =
            object : UpdateCheckSchedule {
                var last = 0L

                override fun shouldCheck(nowEpochMs: Long): Boolean {
                    if (last == 0L) {
                        return true
                    }
                    return nowEpochMs - last >= UpdateCheckPrefs.CHECK_INTERVAL_MS
                }

                override fun recordCheck(nowEpochMs: Long) {
                    last = nowEpochMs
                }
            }
        assertTrue(schedule.shouldCheck(1_000L))
    }

    @Test
    fun shouldCheckRespectsInterval() {
        val schedule =
            object : UpdateCheckSchedule {
                var last = 1_000L

                override fun shouldCheck(nowEpochMs: Long): Boolean {
                    if (last == 0L) {
                        return true
                    }
                    return nowEpochMs - last >= UpdateCheckPrefs.CHECK_INTERVAL_MS
                }

                override fun recordCheck(nowEpochMs: Long) {
                    last = nowEpochMs
                }
            }
        assertFalse(schedule.shouldCheck(1_000L + UpdateCheckPrefs.CHECK_INTERVAL_MS - 1))
        assertTrue(schedule.shouldCheck(1_000L + UpdateCheckPrefs.CHECK_INTERVAL_MS))
    }
}