package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class ApkSigningTest {
    @Test
    fun signingCertificateDigestsMatch_requiresSameCertificateBytes() {
        val certA = byteArrayOf(1, 2, 3)
        val certB = byteArrayOf(4, 5, 6)
        assertTrue(signingCertificateDigestsMatch(listOf(certA), listOf(certA)))
        assertFalse(signingCertificateDigestsMatch(listOf(certA), listOf(certB)))
        assertFalse(signingCertificateDigestsMatch(emptyList(), listOf(certA)))
    }
}