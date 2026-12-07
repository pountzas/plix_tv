package tv.plix.watch

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import tv.plix.ui.watchProviderNotInstalledMessage
import tv.plix.ui.watchSearchForTitleMessage

fun executeWatchHandoffAction(
  context: Context,
  action: WatchHandoffAction,
): String? {
  return when (action) {
    is WatchHandoffAction.ViewTitle ->
      try {
        context.startActivity(
          Intent(Intent.ACTION_VIEW, Uri.parse(action.url))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        null
      } catch (_: ActivityNotFoundException) {
        watchProviderNotInstalledMessage(action.providerName)
      }
    is WatchHandoffAction.LaunchPackage -> {
      val launch = context.packageManager.getLaunchIntentForPackage(action.packageName)
      if (launch == null) {
        watchProviderNotInstalledMessage(action.providerName)
      } else {
        try {
          context.startActivity(launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
          action.searchHint?.let { watchSearchForTitleMessage(it) }
        } catch (_: ActivityNotFoundException) {
          watchProviderNotInstalledMessage(action.providerName)
        }
      }
    }
    is WatchHandoffAction.NotInstalled ->
      watchProviderNotInstalledMessage(action.providerName)
    is WatchHandoffAction.FailedOpen -> watchProviderNotInstalledMessage(action.providerName)
    WatchHandoffAction.Unavailable -> "This service is not available."
  }
}