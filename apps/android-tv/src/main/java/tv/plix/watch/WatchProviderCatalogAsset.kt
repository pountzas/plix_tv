package tv.plix.watch

import android.content.Context

fun loadWatchProviderCatalog(context: Context): WatchProviderCatalog {
  val raw =
    context.assets.open("watch-providers/providers.v1.json").use { stream ->
      stream.bufferedReader().readText()
    }
  return WatchProviderCatalog.parse(raw)
}