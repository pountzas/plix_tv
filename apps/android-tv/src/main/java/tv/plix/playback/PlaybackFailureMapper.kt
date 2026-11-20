package tv.plix.playback

import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException

enum class TvStateKind {
    FileMissingOnPc,
    NeedsConversion,
    ServerUnreachable,
    Generic,
}

enum class TvStateAction {
    Back,
    Ok,
    Retry,
    RePair,
}

data class TvStateContent(
    val kind: TvStateKind,
    val title: String,
    val body: String,
    val primaryAction: TvStateAction,
    val secondaryAction: TvStateAction? = null,
    val detailCode: String? = null,
)

private val codecUnavailableReasons =
    setOf(
        "no_video_codec",
        "audio_codec_unsupported",
    )

fun describePlaybackFailure(
    reason: String? = null,
    error: Throwable? = null,
    serverLabel: String = "Plix server",
): TvStateContent {
    val trimmedReason = reason?.trim()?.takeIf { it.isNotEmpty() }
    if (trimmedReason != null) {
        return mapReason(trimmedReason, serverLabel)
    }
    if (error != null) {
        return mapThrowable(error, serverLabel)
    }
    return genericState(code = "unknown")
}

private fun mapReason(
    reason: String,
    serverLabel: String,
): TvStateContent {
    return when (reason) {
        "file_not_found" ->
            TvStateContent(
                kind = TvStateKind.FileMissingOnPc,
                title = "This file isn't on the PC anymore",
                body = "The file may have moved or been removed. Scan your library on the PC, then try again.",
                primaryAction = TvStateAction.Back,
                detailCode = reason,
            )
        in codecUnavailableReasons ->
            TvStateContent(
                kind = TvStateKind.NeedsConversion,
                title = "This format needs conversion",
                body = "Plix on this TV can't play this file as-is. Convert it on the PC to continue.",
                primaryAction = TvStateAction.Ok,
                detailCode = reason,
            )
        else -> genericState(code = reason)
    }
}

private fun mapThrowable(
    error: Throwable,
    serverLabel: String,
): TvStateContent {
    if (isNetworkFailure(error)) {
        return unreachableServerState(serverLabel)
    }
    return genericState(code = error.message ?: error::class.simpleName.orEmpty())
}

private fun isNetworkFailure(error: Throwable): Boolean {
    var current: Throwable? = error
    while (current != null) {
        when (current) {
            is UnknownHostException,
            is ConnectException,
            is SocketTimeoutException,
            is IOException,
            -> return true
        }
        current = current.cause
    }
    return false
}

private fun unreachableServerState(serverLabel: String): TvStateContent {
    val label = serverLabel.trim().ifEmpty { "Plix server" }
    return TvStateContent(
        kind = TvStateKind.ServerUnreachable,
        title = "Can't reach $label",
        body = "Check that the PC is on, Plix is running in the tray, and both devices are on the same Wi-Fi.",
        primaryAction = TvStateAction.Retry,
        secondaryAction = TvStateAction.RePair,
    )
}

private fun genericState(code: String): TvStateContent {
    val trimmed = code.trim().ifEmpty { "unknown" }
    return TvStateContent(
        kind = TvStateKind.Generic,
        title = "Can't play this right now",
        body = trimmed,
        primaryAction = TvStateAction.Back,
        detailCode = trimmed,
    )
}