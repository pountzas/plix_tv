package tv.plix.events

sealed class DeviceEvent {
    data class Play(
        val sessionId: String,
        val url: String,
        val startPositionMs: Long,
    ) : DeviceEvent()

    data object Pause : DeviceEvent()

    data object Resume : DeviceEvent()

    data class Seek(val positionMs: Long) : DeviceEvent()

    data class Stop(val sessionId: String?) : DeviceEvent()
}
