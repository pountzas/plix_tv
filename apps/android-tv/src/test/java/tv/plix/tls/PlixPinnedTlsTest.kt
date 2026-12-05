package tv.plix.tls

import java.security.cert.CertificateException
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.tls.HandshakeCertificates
import okhttp3.tls.HeldCertificate

class PlixPinnedTlsTest {
    @Test
    fun requireCertPin_failsClosedWhenPinMissing() {
        assertFailsWith<IllegalArgumentException> { requireCertPin(null) }
        assertFailsWith<IllegalArgumentException> { requireCertPin("  ") }
    }

    @Test
    fun pinnedTrustManager_rejects_mismatched_leaf_hash() {
        val held = HeldCertificate.Builder().addSubjectAlternativeName("localhost").build()
        val leaf = held.certificate
        val pin = leafCertSha256Hex(leaf)

        PinnedTrustManager(pin, trustOnFirstUse = false).checkServerTrusted(arrayOf(leaf), "RSA")

        assertFailsWith<CertificateException> {
            PinnedTrustManager("00".repeat(32), trustOnFirstUse = false)
                .checkServerTrusted(arrayOf(leaf), "RSA")
        }
    }

    @Test
    fun rejects_certificate_when_pin_does_not_match() {
        val held = HeldCertificate.Builder().addSubjectAlternativeName("localhost").build()
        val serverCerts =
            HandshakeCertificates.Builder()
                .heldCertificate(held)
                .build()
        val server = MockWebServer()
        server.useHttps(serverCerts.sslSocketFactory(), false)
        server.start()
        server.enqueue(MockResponse().setResponseCode(200).setBody("ok"))
        try {
            val wrongPin = "00".repeat(32)
            val client = plixOkHttpClient(wrongPin)
            assertFailsWith<Exception> {
                client.newCall(Request.Builder().url(server.url("/health")).build()).execute().use { }
            }
        } finally {
            server.shutdown()
        }
    }

    @Test
    fun accepts_certificate_when_pin_matches() {
        val held = HeldCertificate.Builder().addSubjectAlternativeName("localhost").build()
        val pin = leafCertSha256Hex(held.certificate)
        val serverCerts =
            HandshakeCertificates.Builder()
                .heldCertificate(held)
                .build()
        val server = MockWebServer()
        server.useHttps(serverCerts.sslSocketFactory(), false)
        server.start()
        server.enqueue(MockResponse().setResponseCode(200).setBody("ok"))
        try {
            val client = plixOkHttpClient(pin)
            client.newCall(Request.Builder().url(server.url("/health")).build()).execute().use { response ->
                assertEquals(200, response.code)
            }
        } finally {
            server.shutdown()
        }
    }
}