package tv.plix.ui

fun watchOnSectionTitle(): String = "Watch on"

fun watchOnFocusHint(providerName: String): String = "OK Open the $providerName app"

fun notOnYourServicesNote(hiddenNames: List<String>): String? {
  if (hiddenNames.isEmpty()) {
    return null
  }
  return "Not on your services: ${hiddenNames.joinToString(", ")}"
}

fun watchProvidersAttribution(): String = "Streaming availability from JustWatch and TMDB."

fun watchSearchForTitleMessage(title: String): String = "Search for $title in the app."

fun watchProviderNotInstalledMessage(providerName: String): String =
  "$providerName is not installed on this TV."

fun watchCouldNotOpenMessage(providerName: String): String = "Couldn't open $providerName."