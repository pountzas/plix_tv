package tv.plix.watch

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri

fun executeWatchHandoffAction(
  context: Context,
  action: WatchHandoffAction,
): WatchHandoffStatus? {
  return when (action) {
    is WatchHandoffAction.ViewTitle ->
      try {
        context.startActivity(
          Intent(Intent.ACTION_VIEW, Uri.parse(action.url))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        null
      } catch (_: ActivityNotFoundException) {
        watchHandoffStatusForFailedOpen(action.providerName)
      } catch (_: SecurityException) {
        watchHandoffStatusForFailedOpen(action.providerName)
      }
    is WatchHandoffAction.LaunchPackage -> {
      val launch = context.packageManager.getLaunchIntentForPackage(action.packageName)
      if (launch == null) {
        watchHandoffStatusForNotInstalled(action.providerName)
      } else {
        try {
          context.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          action.searchHint?.let { watchHandoffStatusForSearchHint(it) }
        } catch (_: ActivityNotFoundException) {
          watchHandoffStatusForFailedOpen(action.providerName)
        } catch (_: SecurityException) {
          watchHandoffStatusForFailedOpen(action.providerName)
        }
      }
    }
    is WatchHandoffAction.NotInstalled -> watchHandoffStatusForNotInstalled(action.providerName)
    is WatchHandoffAction.FailedOpen -> watchHandoffStatusForFailedOpen(action.providerName)
    WatchHandoffAction.Unavailable -> watchHandoffStatusUnavailable()
  }
}