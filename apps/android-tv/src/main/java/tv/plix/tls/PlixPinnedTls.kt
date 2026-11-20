package tv.plix.tls

import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.okhttp.OkHttpDataSource
import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import okhttp3.OkHttpClient

fun leafCertSha256Hex(certificate: X509Certificate): String {
    val digest = MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
    return digest.joinToString(separator = "") { byte -> "%02x".format(byte) }
}

class PinnedTrustManager(
    private val expectedSha256: String?,
    private val trustOnFirstUse: Boolean,
) : X509TrustManager {
    var observedSha256: String? = null
        private set

    override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {
        throw CertificateException("client certificates not accepted")
    }

    override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
        val leaf = chain.firstOrNull() ?: throw CertificateException("empty certificate chain")
        val got = leafCertSha256Hex(leaf)
        observedSha256 = got
        val expected = expectedSha256?.trim()?.lowercase()
        when {
            expected != null && got != expected -> throw CertificateException("certificate pin mismatch")
            expected == null && !trustOnFirstUse -> throw CertificateException("certificate pin required")
        }
    }

    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}

private val lanHostnameVerifier = HostnameVerifier { _, _ -> true }

fun plixOkHttpClient(
    certSha256: String?,
    trustOnFirstUse: Boolean = false,
): OkHttpClient {
    val trustManager = PinnedTrustManager(certSha256, trustOnFirstUse)
    val sslContext = SSLContext.getInstance("TLS")
    sslContext.init(null, arrayOf<TrustManager>(trustManager), null)
    return OkHttpClient.Builder()
        .sslSocketFactory(sslContext.socketFactory, trustManager)
        .hostnameVerifier(lanHostnameVerifier)
        .build()
}

fun requireCertPin(certSha256: String?): String {
    val pin = certSha256?.trim()?.lowercase().orEmpty()
    require(pin.isNotEmpty()) { "certSha256 required for LAN TLS" }
    return pin
}

@androidx.media3.common.util.UnstableApi
fun plixHttpDataSourceFactory(
    certSha256: String?,
    authToken: String?,
    trustOnFirstUse: Boolean = false,
): DataSource.Factory {
    val headers = playbackHttpHeaders(authToken)
    val client = plixOkHttpClient(certSha256, trustOnFirstUse)
    return OkHttpDataSource.Factory(client).setDefaultRequestProperties(headers)
}

private fun playbackHttpHeaders(authToken: String?): Map<String, String> {
    if (authToken.isNullOrBlank()) {
        return emptyMap()
    }
    return mapOf("Authorization" to "Bearer ${authToken.trim()}")
}