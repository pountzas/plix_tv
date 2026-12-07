package tv.plix.watch

import java.io.IOException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.test.runTest
import kotlin.test.assertFailsWith
import tv.plix.api.WatchProvidersDto

class WatchProvidersFetchTest {
  @Test
  fun returnsNullWhenProviderCallThrows() = runTest {
    val result =
      fetchWatchProvidersOrNull {
        throw IOException("watch providers unavailable")
      }
    assertNull(result)
  }

  @Test
  fun rethrowsCancellationException() = runTest {
    assertFailsWith<CancellationException> {
      fetchWatchProvidersOrNull {
        throw CancellationException("navigated away")
      }
    }
  }

  @Test
  fun returnsDtoOnSuccess() = runTest {
    val dto = WatchProvidersDto(region = "GR", providers = emptyList())
    val result =
      fetchWatchProvidersOrNull {
        dto
      }
    assertEquals(dto, result)
  }
}