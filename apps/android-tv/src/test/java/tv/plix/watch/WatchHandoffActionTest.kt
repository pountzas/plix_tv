package tv.plix.watch

import kotlin.test.Test
import kotlin.test.assertEquals

class WatchHandoffActionTest {
  @Test
  fun titleLinkMapsToViewAction() {
    val action =
      toWatchHandoffAction(
        providerName = "Netflix",
        handoff = WatchHandoffResult.TitleLink("https://www.netflix.com/title/1?source=30"),
      )
    assertEquals(
      WatchHandoffAction.ViewTitle(
        url = "https://www.netflix.com/title/1?source=30",
        providerName = "Netflix",
      ),
      action,
    )
  }

  @Test
  fun launchAppMapsToPackageLaunchWithSearchMessage() {
    val action =
      toWatchHandoffAction(
        providerName = "Netflix",
        handoff =
          WatchHandoffResult.LaunchApp(
            packageName = "com.netflix.ninja",
            searchTitleHint = "Heat (1995)",
          ),
      )
    assertEquals(
      WatchHandoffAction.LaunchPackage(
        packageName = "com.netflix.ninja",
        searchHint = "Heat (1995)",
        providerName = "Netflix",
      ),
      action,
    )
  }

  @Test
  fun notInstalledMapsToVisibleFailureState() {
    val action =
      toWatchHandoffAction(
        providerName = "Disney+",
        handoff =
          WatchHandoffResult.NotInstalled(
            homepage = "https://www.disneyplus.com",
            packageName = "com.disney.disneyplus",
          ),
      )
    assertEquals(
      WatchHandoffAction.NotInstalled(
        providerName = "Disney+",
        packageName = "com.disney.disneyplus",
      ),
      action,
    )
  }
}