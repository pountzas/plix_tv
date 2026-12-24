package tv.plix.greekfree

fun shouldUseBrowserFallback(
    pageLoaded: Boolean,
    autoplayTimedOut: Boolean,
): Boolean = !pageLoaded || autoplayTimedOut