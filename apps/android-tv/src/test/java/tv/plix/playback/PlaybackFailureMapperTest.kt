package tv.plix.playback

import java.io.IOException
import java.net.ConnectException
import java.net.SocketTimeoutException
import java.net.UnknownHostException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class PlaybackFailureMapperTest {
    @Test
    fun fileNotFound_mapsToCantPlayOnPc() {
        val state =
            describePlaybackFailure(
                reason = "file_not_found",
                serverLabel = "NIKOS-PC",
            )
        assertEquals(TvStateKind.FileMissingOnPc, state.kind)
        assertEquals("This file isn't on the PC anymore", state.title)
        assertEquals(TvStateAction.Back, state.primaryAction)
        assertNull(state.secondaryAction)
        assertEquals("file_not_found", state.detailCode)
    }

    @Test
    fun unsupportedVideoCodec_mapsToNeedsConversion() {
        val state = describePlaybackFailure(reason = "no_video_codec")
        assertEquals(TvStateKind.NeedsConversion, state.kind)
        assertEquals("This format needs conversion", state.title)
        assertEquals(TvStateAction.Ok, state.primaryAction)
    }

    @Test
    fun unsupportedAudioCodec_mapsToNeedsConversion() {
        val state = describePlaybackFailure(reason = "audio_codec_unsupported")
        assertEquals(TvStateKind.NeedsConversion, state.kind)
        assertEquals(TvStateAction.Ok, state.primaryAction)
    }

    @Test
    fun connectException_mapsToUnreachableServer() {
        val state =
            describePlaybackFailure(
                error = ConnectException("Connection refused"),
                serverLabel = "NIKOS-PC",
            )
        assertEquals(TvStateKind.ServerUnreachable, state.kind)
        assertEquals("Can't reach NIKOS-PC", state.title)
        assertEquals(TvStateAction.Retry, state.primaryAction)
        assertEquals(TvStateAction.RePair, state.secondaryAction)
    }

    @Test
    fun unknownHost_mapsToUnreachableServer() {
        val state =
            describePlaybackFailure(
                error = UnknownHostException("nope"),
                serverLabel = "Plix Server",
            )
        assertEquals(TvStateKind.ServerUnreachable, state.kind)
        assertEquals("Can't reach Plix Server", state.title)
        assertEquals(TvStateAction.Retry, state.primaryAction)
    }

    @Test
    fun socketTimeout_mapsToUnreachableServer() {
        val state =
            describePlaybackFailure(
                error = SocketTimeoutException("timed out"),
                serverLabel = "NIKOS-PC",
            )
        assertEquals(TvStateKind.ServerUnreachable, state.kind)
        assertEquals(TvStateAction.Retry, state.primaryAction)
    }

    @Test
    fun ioException_mapsToUnreachableServer() {
        val state =
            describePlaybackFailure(
                error = IOException("network error"),
                serverLabel = "NIKOS-PC",
            )
        assertEquals(TvStateKind.ServerUnreachable, state.kind)
    }

    @Test
    fun unknownReason_mapsToGenericWithCode() {
        val state = describePlaybackFailure(reason = "mystery_reason")
        assertEquals(TvStateKind.Generic, state.kind)
        assertEquals("Can't play this right now", state.title)
        assertEquals(TvStateAction.Back, state.primaryAction)
        assertEquals("mystery_reason", state.detailCode)
        assertEquals("mystery_reason", state.body)
    }

    @Test
    fun unknownThrowable_mapsToGenericWithMessage() {
        val state = describePlaybackFailure(error = IllegalStateException("boom"))
        assertEquals(TvStateKind.Generic, state.kind)
        assertEquals(TvStateAction.Back, state.primaryAction)
        assertEquals("boom", state.detailCode)
    }

    @Test
    fun reasonWinsOverExceptionWhenBothPresent() {
        val state =
            describePlaybackFailure(
                reason = "file_not_found",
                error = IOException("ignored"),
            )
        assertEquals(TvStateKind.FileMissingOnPc, state.kind)
    }
}