package tv.plix.watch

enum class WatchPlatform {
  Tv,
}

data class ResolveWatchHandoffInput(
  val providerId: Int,
  val platform: WatchPlatform,
  val serviceTitleId: String? = null,
  val isPackageInstalled: Boolean = false,
  val titleSearchHint: String? = null,
)

sealed class WatchHandoffResult {
  data class TitleLink(val url: String) : WatchHandoffResult()

  data class LaunchApp(
    val packageName: String,
    val searchTitleHint: String? = null,
  ) : WatchHandoffResult()

  data class NotInstalled(
    val homepage: String? = null,
    val packageName: String,
  ) : WatchHandoffResult()

  data object Unavailable : WatchHandoffResult()
}

sealed class WatchHandoffAction {
  data class ViewTitle(
    val url: String,
    val providerName: String,
  ) : WatchHandoffAction()

  data class LaunchPackage(
    val packageName: String,
    val searchHint: String?,
    val providerName: String,
  ) : WatchHandoffAction()

  data class NotInstalled(
    val providerName: String,
    val packageName: String,
  ) : WatchHandoffAction()

  data class FailedOpen(val providerName: String) : WatchHandoffAction()

  data object Unavailable : WatchHandoffAction()
}