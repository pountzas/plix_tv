package tv.plix.watch

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class ProviderTitleLinksJson(
  val pattern: String,
  val tvPattern: String? = null,
)

@Serializable
data class WatchProviderEntryJson(
  val name: String,
  val packages: ProviderPackagesJson,
  val homepage: String,
  val titleLinks: ProviderTitleLinksJson? = null,
  val launchOnly: Boolean = false,
  val packageVerificationNote: String? = null,
)

@Serializable
data class ProviderPackagesJson(
  val phone: String? = null,
  val tv: String,
)

@Serializable
data class WatchProvidersMapJson(
  val schemaVersion: Int,
  val providers: Map<String, WatchProviderEntryJson> = emptyMap(),
  val pendingProviders: List<WatchProviderEntryJson> = emptyList(),
)

data class WatchProviderCatalog(
  private val providers: Map<Int, WatchProviderEntryJson>,
  private val greekOperatorNames: Set<String>,
) {
  fun entry(providerId: Int): WatchProviderEntryJson? = providers[providerId]

  fun isGreekOperator(name: String): Boolean = greekOperatorNames.contains(name)

  fun knownProviderOptions(): List<SettingsProviderOption> =
    providers.map { (providerId, entry) ->
      SettingsProviderOption(providerId = providerId, name = entry.name)
    }

  companion object {
    private val json = Json { ignoreUnknownKeys = true }

    fun parse(raw: String): WatchProviderCatalog {
      val decoded = json.decodeFromString<WatchProvidersMapJson>(raw)
      require(decoded.schemaVersion == 1) { "Unsupported watch providers schema ${decoded.schemaVersion}" }
      val byId =
        decoded.providers.mapKeys { (key, _) ->
          key.toIntOrNull() ?: error("Invalid provider id $key")
        }
      val greekNames = decoded.pendingProviders.map { it.name }.toSet()
      return WatchProviderCatalog(byId, greekNames)
    }
  }
}