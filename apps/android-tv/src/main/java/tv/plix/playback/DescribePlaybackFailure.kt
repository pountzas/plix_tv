package tv.plix.playback

import tv.plix.api.PlixHttpException
import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

enum class StateScreenAction {
    Back,
    Ok,
    Retry,
}

data class PlaybackFailureDescription(
    val icon: String,
    val title: String,
    val body: String,
    val primaryAction: StateScreenAction,
    val primaryActionLabel: String,
    val showRePairSecondary: Boolean = false,
)

private val needsConversionReasons =
    setOf(
        "no_video_codec",
        "audio_codec_unsupported",
    )

fun describePlaybackFailure(reason: String): PlaybackFailureDescription =
    when (reason.trim()) {
        "file_not_found" ->
            PlaybackFailureDescription(
                icon = "!",
                title = "This file isn't on the PC anymore",
                body = "Run a library scan on the PC if the file was moved or renamed.",
                primaryAction = StateScreenAction.Back,
                primaryActionLabel = "Back",
            )
        in needsConversionReasons ->
            PlaybackFailureDescription(
                icon = "!",
                title = "This format needs conversion",
                body = "This file uses a format your TV can't play directly.",
                primaryAction = StateScreenAction.Ok,
                primaryActionLabel = "OK",
            )
        else ->
            PlaybackFailureDescription(
                icon = "!",
                title = "Can't play this item",
                body = "Reason: $reason",
                primaryAction = StateScreenAction.Back,
                primaryActionLabel = "Back",
            )
    }

fun describePlaybackFailure(
    exception: Throwable,
    serverDisplayName: String,
): PlaybackFailureDescription {
    if (exception is PlixHttpException && exception.code == 404) {
        val path = exception.message.orEmpty()
        if (path.contains("/api/playback/session")) {
            return PlaybackFailureDescription(
                icon = "!",
                title = "Not available on this device",
                body = "Not available on this device",
                primaryAction = StateScreenAction.Back,
                primaryActionLabel = "Back",
            )
        }
    }
    if (isNetworkFailure(exception)) {
        return PlaybackFailureDescription(
            icon = "!",
            title = "Can't reach $serverDisplayName",
            body = "Check the PC is on, Plix is running in the tray, and this TV is on the same Wi‑Fi.",
            primaryAction = StateScreenAction.Retry,
            primaryActionLabel = "Retry",
            showRePairSecondary = true,
        )
    }
    val message = exception.message?.trim().orEmpty()
    return PlaybackFailureDescription(
        icon = "!",
        title = "Can't play this item",
        body = message.ifEmpty { "Something went wrong." },
        primaryAction = StateScreenAction.Back,
        primaryActionLabel = "Back",
    )
}

fun describeLoadFailure(
    exception: Throwable,
    @Suppress("UNUSED_PARAMETER") serverDisplayName: String,
): PlaybackFailureDescription {
    val network = isNetworkFailure(exception)
    val message = exception.message?.trim().orEmpty()
    val body =
        when {
            network ->
                "Check the PC is on, Plix is running in the tray, and this TV is on the same Wi‑Fi."
            message.isNotEmpty() -> message
            else -> "Something went wrong."
        }
    return PlaybackFailureDescription(
        icon = "!",
        title = "Couldn't load your library",
        body = body,
        primaryAction = StateScreenAction.Retry,
        primaryActionLabel = "Retry",
        showRePairSecondary = true,
    )
}

private fun isNetworkFailure(exception: Throwable): Boolean {
    var current: Throwable? = exception
    while (current != null) {
        when (current) {
            is UnknownHostException,
            is ConnectException,
            is SocketTimeoutException,
            -> return true
            is IOException -> {
                val msg = current.message?.lowercase().orEmpty()
                if (
                    msg.contains("timeout") ||
                    msg.contains("failed to connect") ||
                    msg.contains("unable to resolve")
                ) {
                    return true
                }
            }
        }
        current = current.cause
    }
    return false
}