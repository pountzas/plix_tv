package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals

class ResolveWatchHandoffTest {
  @Test
  fun netflixTvTitleLinkUsesTitlePathAndSource30() {
    val result =
      resolveWatchHandoff(
        ResolveWatchHandoffInput(
          providerId = 8,
          platform = WatchPlatform.Tv,
          serviceTitleId = "60020623",
          isPackageInstalled = true,
        ),
        catalog = testCatalog,
      )
    assertEquals(
      WatchHandoffResult.TitleLink("https://www.netflix.com/title/60020623?source=30"),
      result,
    )
    val url = (result as WatchHandoffResult.TitleLink).url
    assert(url.contains("/title/"))
    assertFalse(url.contains("/watch/"))
    assert(url.contains("source=30"))
  }

  @Test
  fun tvWithTitleIdReportsNotInstalledWhenPackageMissing() {
    val result =
      resolveWatchHandoff(
        ResolveWatchHandoffInput(
          providerId = 8,
          platform = WatchPlatform.Tv,
          serviceTitleId = "60020623",
          isPackageInstalled = false,
        ),
        catalog = testCatalog,
      )
    assertEquals(
      WatchHandoffResult.NotInstalled(
        homepage = "https://www.netflix.com",
        packageName = "com.netflix.ninja",
      ),
      result,
    )
  }

  @Test
  fun tvWithoutTitleIdLaunchesInstalledAppWithSearchHint() {
    val result =
      resolveWatchHandoff(
        ResolveWatchHandoffInput(
          providerId = 8,
          platform = WatchPlatform.Tv,
          isPackageInstalled = true,
          titleSearchHint = "Heat (1995)",
        ),
        catalog = testCatalog,
      )
    assertEquals(
      WatchHandoffResult.LaunchApp(
        packageName = "com.netflix.ninja",
        searchTitleHint = "Heat (1995)",
      ),
      result,
    )
  }

  @Test
  fun neverInventsTitleLinkWithoutServiceTitleId() {
    val result =
      resolveWatchHandoff(
        ResolveWatchHandoffInput(
          providerId = 8,
          platform = WatchPlatform.Tv,
          isPackageInstalled = true,
          titleSearchHint = "Inception",
        ),
        catalog = testCatalog,
      )
    assertNotEquals(WatchHandoffResult.TitleLink::class, result::class)
  }

  @Test
  fun unknownProviderIsUnavailable() {
    val result =
      resolveWatchHandoff(
        ResolveWatchHandoffInput(
          providerId = 999_999,
          platform = WatchPlatform.Tv,
          isPackageInstalled = true,
        ),
        catalog = testCatalog,
      )
    assertEquals(WatchHandoffResult.Unavailable, result)
  }

  companion object {
    private val testCatalog: WatchProviderCatalog =
      WatchProviderCatalog.parse(
        """
        {
          "schemaVersion": 1,
          "providers": {
            "8": {
              "name": "Netflix",
              "packages": { "tv": "com.netflix.ninja" },
              "homepage": "https://www.netflix.com",
              "titleLinks": {
                "pattern": "https://www.netflix.com/title/{id}",
                "tvPattern": "https://www.netflix.com/title/{id}?source=30"
              }
            }
          }
        }
        """.trimIndent(),
      )
  }
}