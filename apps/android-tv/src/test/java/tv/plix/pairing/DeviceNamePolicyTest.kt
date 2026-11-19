package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals

class DeviceNamePolicyTest {
  @Test
  fun suggestedName_prefersSystemDeviceName() {
    assertEquals("Bedroom TV", DeviceNamePolicy.suggestedName("Bedroom TV"))
  }

  @Test
  fun suggestedName_usesLivingRoomWhenSystemNameMissing() {
    assertEquals("Living room TV", DeviceNamePolicy.suggestedName(null))
    assertEquals("Living room TV", DeviceNamePolicy.suggestedName("  "))
  }

  @Test
  fun resolveOnConfirm_usesTrimmedEntry() {
    assertEquals(
      "Office TV",
      DeviceNamePolicy.resolveOnConfirm(userEntered = "  Office TV  ", fallbackSuggestion = "Living room TV"),
    )
  }

  @Test
  fun resolveOnConfirm_fallsBackToSuggestionWhenBlank() {
    assertEquals(
      "Living room TV",
      DeviceNamePolicy.resolveOnConfirm(userEntered = "   ", fallbackSuggestion = "Living room TV"),
    )
  }

  @Test
  fun resolveOnCancel_usesSystemNameWhenPresent() {
    assertEquals(
      "SHIELD",
      DeviceNamePolicy.resolveOnCancel(systemDeviceName = "SHIELD", randomSuffix = "a1b2"),
    )
  }

  @Test
  fun resolveOnCancel_generatesPlixTvSuffixWhenSystemNameMissing() {
    assertEquals(
      "Plix TV a1b2",
      DeviceNamePolicy.resolveOnCancel(systemDeviceName = null, randomSuffix = "a1b2"),
    )
  }
}