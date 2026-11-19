package tv.plix.pairing

import kotlin.random.Random

fun pairingNameSuffix(random: Random = Random.Default): String =
    buildString(4) {
        repeat(4) {
            append(HEX_CHARS[random.nextInt(HEX_CHARS.length)])
        }
    }

private const val HEX_CHARS = "0123456789abcdef"