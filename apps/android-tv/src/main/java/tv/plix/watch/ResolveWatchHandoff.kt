package tv.plix.watch

import java.net.URLEncoder
import java.nio.charset.StandardCharsets

fun resolveWatchHandoff(
  input: ResolveWatchHandoffInput,
  catalog: WatchProviderCatalog,
): WatchHandoffResult {
  val provider = catalog.entry(input.providerId) ?: return WatchHandoffResult.Unavailable
  val packageName = provider.packages.tv
  val installed = input.isPackageInstalled

  if (input.platform == WatchPlatform.Tv && !installed) {
    return WatchHandoffResult.NotInstalled(homepage = provider.homepage, packageName = packageName)
  }

  val serviceTitleId = input.serviceTitleId?.trim().orEmpty()
  if (serviceTitleId.isNotEmpty() && provider.titleLinks != null && !provider.launchOnly) {
    val titleUrl =
      buildTitleUrl(
        input.platform,
        provider.titleLinks.pattern,
        provider.titleLinks.tvPattern,
        serviceTitleId,
      )
    if (titleUrl != null) {
      return WatchHandoffResult.TitleLink(titleUrl)
    }
  }

  if (input.platform == WatchPlatform.Tv) {
    return WatchHandoffResult.LaunchApp(
      packageName = packageName,
      searchTitleHint = input.titleSearchHint,
    )
  }

  return WatchHandoffResult.Unavailable
}

private fun buildTitleUrl(
  platform: WatchPlatform,
  pattern: String,
  tvPattern: String?,
  serviceTitleId: String,
): String? {
  if (pattern.contains("/watch/")) {
    return null
  }
  val template =
    when {
      platform == WatchPlatform.Tv && !tvPattern.isNullOrBlank() -> tvPattern
      else -> pattern
    }
  val encoded = URLEncoder.encode(serviceTitleId, StandardCharsets.UTF_8)
  if (encoded.isEmpty()) {
    return null
  }
  return template.replace("{id}", encoded)
}