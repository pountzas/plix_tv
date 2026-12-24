package tv.plix.greekfree

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class OfficialPageWebViewPolicyTest {
    @Test
    fun shouldOpenBrowserFallback_whenPageLoadFailed() {
        assertTrue(shouldUseBrowserFallback(pageLoaded = false, autoplayTimedOut = false))
    }

    @Test
    fun shouldOpenBrowserFallback_whenAutoplayTimedOut() {
        assertTrue(shouldUseBrowserFallback(pageLoaded = true, autoplayTimedOut = true))
    }

    @Test
    fun staysInWebView_whenPageLoadedAndNotTimedOut() {
        assertFalse(shouldUseBrowserFallback(pageLoaded = true, autoplayTimedOut = false))
    }
}