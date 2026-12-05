package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.api.UpdateManifestDto
import tv.plix.pairing.FakePlixApi
import java.io.File
import java.nio.file.Files

class ApkDownloaderTest {
    @Test
    fun downloadVerified_rejectsTraversalFileName_withoutWriting() = runTest {
        val bytes = "safe-payload".encodeToByteArray()
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        val manifest =
            UpdateManifestDto(
                versionName = "0.5.0",
                versionCode = 99,
                sha256 = sha256Hex(bytes),
                size = bytes.size.toLong(),
                fileName = "../../shared_prefs/evil.apk",
                minSdk = 23,
            )
        api.apkBytes = bytes
        val updatesDir = Files.createTempDirectory("plix-apk-download").toFile()
        val sibling = File(updatesDir.parentFile, "evil.apk")
        val downloader = ApkDownloader(api, updatesDir)

        val result = downloader.downloadVerified(manifest)

        assertNull(result)
        assertNull(api.lastDownloadedApkName)
        assertTrue(!sibling.exists())
        assertTrue(updatesDir.listFiles().isNullOrEmpty())
        updatesDir.deleteRecursively()
    }

    @Test
    fun downloadVerified_writesToFixedLocalName() = runTest {
        val bytes = "safe-payload".encodeToByteArray()
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        val manifest =
            UpdateManifestDto(
                versionName = "0.5.0",
                versionCode = 99,
                sha256 = sha256Hex(bytes),
                size = bytes.size.toLong(),
                fileName = "plix-tv.apk",
                minSdk = 23,
            )
        api.apkBytes = bytes
        val updatesDir = Files.createTempDirectory("plix-apk-download").toFile()
        val downloader = ApkDownloader(api, updatesDir)

        val result = downloader.downloadVerified(manifest)

        assertEquals(File(updatesDir, LOCAL_UPDATE_APK_FILE), result)
        assertEquals("plix-tv.apk", api.lastDownloadedApkName)
        updatesDir.deleteRecursively()
    }
}