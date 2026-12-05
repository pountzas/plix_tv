package tv.plix.updates

interface UpdateCheckSchedule {
    fun shouldCheck(nowEpochMs: Long): Boolean

    fun recordCheck(nowEpochMs: Long)
}

class UpdateCheckPrefs(context: android.content.Context) : UpdateCheckSchedule {
    private val prefs =
        context.applicationContext.getSharedPreferences(PREFS_NAME, android.content.Context.MODE_PRIVATE)

    override fun shouldCheck(nowEpochMs: Long): Boolean {
        val last = prefs.getLong(KEY_LAST_CHECK_MS, 0L)
        if (last == 0L) {
            return true
        }
        return nowEpochMs - last >= CHECK_INTERVAL_MS
    }

    override fun recordCheck(nowEpochMs: Long) {
        prefs.edit().putLong(KEY_LAST_CHECK_MS, nowEpochMs).apply()
    }

    companion object {
        private const val PREFS_NAME = "plix_tv_update_checks"
        private const val KEY_LAST_CHECK_MS = "last_check_ms"
        const val CHECK_INTERVAL_MS = 24L * 60L * 60L * 1000L
    }
}