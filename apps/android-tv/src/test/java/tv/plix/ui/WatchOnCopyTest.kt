package tv.plix.ui

import kotlin.test.Test
import kotlin.test.assertEquals

class WatchOnCopyTest {
  @Test
  fun focusHintNamesFocusedProvider() {
    assertEquals("OK Open the ERTFLIX app", watchOnFocusHint("ERTFLIX"))
  }

  @Test
  fun notOnYourServicesNoteListsHiddenNames() {
    assertEquals(
      "Not on your services: Netflix, Prime Video, HBO Max, Cosmote TV",
      notOnYourServicesNote(listOf("Netflix", "Prime Video", "HBO Max", "Cosmote TV")),
    )
  }

  @Test
  fun attributionMentionsJustWatchAndTmdb() {
    assertEquals(
      "Streaming availability from JustWatch and TMDB.",
      watchProvidersAttribution(),
    )
  }

  @Test
  fun searchForTitleMessageUsesTitle() {
    assertEquals(
      "Search for Heat (1995) in the app.",
      watchSearchForTitleMessage("Heat (1995)"),
    )
  }

  @Test
  fun notInstalledMessageNamesProvider() {
    assertEquals(
      "Netflix is not installed on this TV.",
      watchProviderNotInstalledMessage("Netflix"),
    )
  }

  @Test
  fun couldNotOpenMessageNamesProvider() {
    assertEquals("Couldn't open ERTFLIX.", watchCouldNotOpenMessage("ERTFLIX"))
  }
}