package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.GreekFreeTvPlayerSelectorChannelDto
import tv.plix.api.GreekFreeTvPlayerSelectorConfigDto

class GreekFreeTvPlaybackPathTest {
    private val config =
        GreekFreeTvPlayerSelectorConfigDto(
            version = 1,
            channels =
                mapOf(
                    "mega" to GreekFreeTvPlayerSelectorChannelDto(playMode = "webview"),
                    "ertflix" to
                        GreekFreeTvPlayerSelectorChannelDto(
                            playMode = "handoff",
                            androidTvAppPackage = "com.ertflix.app",
                        ),
                ),
        )

    @Test
    fun watchRegionNotGr_hidesGreekLibrary() {
        assertEquals(
            GreekFreeTvPlaybackPath.Hidden,
            resolveGreekFreeTvPlaybackPath(watchRegion = "DE", channelId = "mega", selectorConfig = config),
        )
    }

    @Test
    fun webviewChannel_usesOfficialWebView() {
        assertEquals(
            GreekFreeTvPlaybackPath.OfficialWebView,
            resolveGreekFreeTvPlaybackPath(watchRegion = "GR", channelId = "mega", selectorConfig = config),
        )
    }

    @Test
    fun ertflixChannel_usesHandoff() {
        assertEquals(
            GreekFreeTvPlaybackPath.OfficialHandoff,
            resolveGreekFreeTvPlaybackPath(watchRegion = "GR", channelId = "ertflix", selectorConfig = config),
        )
    }

    @Test
    fun libraryMediaId_notInGreekCatalog_usesMedia3() {
        assertEquals(
            GreekFreeTvPlaybackPath.LibraryMedia3,
            resolveLibraryPlaybackPath(
                mediaId = "movie-local",
                greekTitleIds = setOf("gftv-1"),
            ),
        )
    }

    @Test
    fun greekCatalogId_neverUsesMedia3() {
        assertEquals(
            GreekFreeTvPlaybackPath.OfficialWebView,
            resolveLibraryPlaybackPath(
                mediaId = "gftv-1",
                greekTitleIds = setOf("gftv-1"),
            ),
        )
    }

    @Test
    fun missingSelectorEntry_fallsBackToBrowser() {
        assertEquals(
            GreekFreeTvPlaybackPath.BrowserFallback,
            resolveGreekFreeTvPlaybackPath(watchRegion = "GR", channelId = "skai", selectorConfig = config),
        )
    }
}