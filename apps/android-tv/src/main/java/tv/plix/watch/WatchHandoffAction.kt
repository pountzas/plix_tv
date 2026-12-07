package tv.plix.watch

fun toWatchHandoffAction(
  providerName: String,
  handoff: WatchHandoffResult,
): WatchHandoffAction =
  when (handoff) {
    is WatchHandoffResult.TitleLink ->
      WatchHandoffAction.ViewTitle(url = handoff.url, providerName = providerName)
    is WatchHandoffResult.LaunchApp ->
      WatchHandoffAction.LaunchPackage(
        packageName = handoff.packageName,
        searchHint = handoff.searchTitleHint,
        providerName = providerName,
      )
    is WatchHandoffResult.NotInstalled ->
      WatchHandoffAction.NotInstalled(
        providerName = providerName,
        packageName = handoff.packageName,
      )
    WatchHandoffResult.Unavailable -> WatchHandoffAction.Unavailable
  }