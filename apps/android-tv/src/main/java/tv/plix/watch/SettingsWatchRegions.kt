package tv.plix.watch

data class WatchRegionOption(
  val code: String,
  val name: String,
)

/** Matches Paper frame FQ-0 / mobile SC-0 region list. */
val SETTINGS_WATCH_REGIONS: List<WatchRegionOption> =
  listOf(
    WatchRegionOption(code = "GR", name = "Greece"),
    WatchRegionOption(code = "CY", name = "Cyprus"),
    WatchRegionOption(code = "DE", name = "Germany"),
    WatchRegionOption(code = "IT", name = "Italy"),
    WatchRegionOption(code = "GB", name = "United Kingdom"),
    WatchRegionOption(code = "US", name = "United States"),
  )

fun watchRegionDisplayName(code: String): String? =
  SETTINGS_WATCH_REGIONS.find { entry -> entry.code == code.uppercase() }?.name

fun filterWatchRegions(
  query: String,
  regions: List<WatchRegionOption> = SETTINGS_WATCH_REGIONS,
): List<WatchRegionOption> {
  val normalized = query.trim().lowercase()
  if (normalized.isEmpty()) {
    return regions
  }
  return regions.filter { entry ->
    entry.code.lowercase().contains(normalized) || entry.name.lowercase().contains(normalized)
  }
}