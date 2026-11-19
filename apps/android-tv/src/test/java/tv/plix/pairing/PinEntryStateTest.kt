package tv.plix.pairing

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class PinEntryStateTest {
  private val fresh = PinEntryState()

  @Test
  fun appendDigit_addsUpToSixDigits() {
    var state = fresh
    "123456".forEach { state = state.appendDigit(it) }
    assertEquals("123456", state.digits)
    state = state.appendDigit('7')
    assertEquals("123456", state.digits)
  }

  @Test
  fun appendDigit_ignoresNonDigits() {
    val state = fresh.appendDigit('a').appendDigit('5')
    assertEquals("5", state.digits)
  }

  @Test
  fun backspace_removesLastDigit() {
    val state = fresh.appendDigit('1').appendDigit('2').backspace()
    assertEquals("1", state.digits)
  }

  @Test
  fun backspace_onEmpty_isNoOp() {
    assertEquals("", fresh.backspace().digits)
  }

  @Test
  fun isComplete_andCanSubmit_onlyAtSixDigits() {
    assertFalse(fresh.isComplete)
    assertFalse(fresh.canSubmit)
    val almost = fresh.appendDigit('1').appendDigit('2').appendDigit('3').appendDigit('4').appendDigit('5')
    assertFalse(almost.canSubmit)
    val full = almost.appendDigit('6')
    assertTrue(full.isComplete)
    assertTrue(full.canSubmit)
  }

  @Test
  fun clear_resetsDigits() {
    val state = fresh.appendDigit('9').clear()
    assertEquals("", state.digits)
    assertFalse(state.canSubmit)
  }
}