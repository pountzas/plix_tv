package expo.modules.plixpinnedhttp

import java.security.MessageDigest
import java.security.cert.CertificateException
import java.security.cert.X509Certificate
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import okhttp3.OkHttpClient

internal fun leafSha256Hex(certificate: X509Certificate): String {
  val digest = MessageDigest.getInstance("SHA-256").digest(certificate.encoded)
  return digest.joinToString(separator = "") { byte -> "%02x".format(byte) }
}

internal class PinnedTrustManager(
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
    val got = leafSha256Hex(leaf)
    observedSha256 = got
    val expected = expectedSha256?.trim()?.lowercase()
    when {
      expected != null && got != expected -> throw CertificateException("certificate pin mismatch")
      expected == null && !trustOnFirstUse -> throw CertificateException("certificate pin required")
    }
  }

  override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
}

internal fun pinnedOkHttpClient(
  certSha256: String?,
  trustOnFirstUse: Boolean,
): Pair<OkHttpClient, PinnedTrustManager> {
  val trustManager = PinnedTrustManager(certSha256, trustOnFirstUse)
  val sslContext = SSLContext.getInstance("TLS")
  sslContext.init(null, arrayOf<TrustManager>(trustManager), null)
  val client =
    OkHttpClient.Builder()
      .sslSocketFactory(sslContext.socketFactory, trustManager)
      .hostnameVerifier(HostnameVerifier { _, _ -> true })
      .build()
  return client to trustManager
}