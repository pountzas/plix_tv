package tv.plix.watch

import tv.plix.ui.watchCouldNotOpenMessage
import tv.plix.ui.watchProviderNotInstalledMessage
import tv.plix.ui.watchSearchForTitleMessage

data class WatchHandoffStatus(
  val message: String,
  val isError: Boolean,
)

fun watchHandoffStatusForSearchHint(title: String): WatchHandoffStatus =
  WatchHandoffStatus(
    message = watchSearchForTitleMessage(title),
    isError = false,
  )

fun watchHandoffStatusForNotInstalled(providerName: String): WatchHandoffStatus =
  WatchHandoffStatus(
    message = watchProviderNotInstalledMessage(providerName),
    isError = true,
  )

fun watchHandoffStatusForFailedOpen(providerName: String): WatchHandoffStatus =
  WatchHandoffStatus(
    message = watchCouldNotOpenMessage(providerName),
    isError = true,
  )

fun watchHandoffStatusUnavailable(): WatchHandoffStatus =
  WatchHandoffStatus(
    message = "This service is not available.",
    isError = true,
  )