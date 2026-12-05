package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.api.UpdateManifestDto
import tv.plix.pairing.FakePlixApi
import java.io.File
import java.io.IOException
import java.nio.file.Files

class SettingsUpdateRunnerTest {
    private val manifest =
        UpdateManifestDto(
            versionName = "0.5.0",
            versionCode = 99,
            sha256 = "unused",
            size = 4,
            fileName = "plix-tv.apk",
            minSdk = 23,
        )

    @Test
    fun checkForUpdates_mapsReadyManifestToCheckResult() = runTest {
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest = manifest
        val runner = runner(api)

        val event = runner.checkForUpdates()

        val result = assertIs<SettingsUpdateEvent.CheckResult>(event)
        assertIs<UpdateEvaluation.Ready>(result.evaluation)
    }

    @Test
    fun downloadAndInstall_downloadIOException_returnsDownloadAndInstallFailed() = runTest {
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.apkDownloadFailure = IOException("network reset")
        val runner = runner(api)

        val event = runner.downloadAndInstall(manifest) { _, _ -> }

        val failed = assertIs<SettingsUpdateEvent.DownloadAndInstallFailed>(event)
        assertEquals("network reset", failed.message)
    }

    @Test
    fun downloadAndInstall_verifiedApk_startsInstall() = runTest {
        val bytes = "fake".encodeToByteArray()
        val signedManifest =
            manifest.copy(
                sha256 = sha256Hex(bytes),
                size = bytes.size.toLong(),
            )
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.apkBytes = bytes
        var progressCalls = 0
        val runner = runner(api)

        val event =
            runner.downloadAndInstall(signedManifest) { _, _ ->
                progressCalls += 1
            }

        val started = assertIs<SettingsUpdateEvent.InstallStarted>(event)
        assertEquals("0.5.0", started.versionName)
        assert(progressCalls > 0)
    }

    private fun runner(api: FakePlixApi): SettingsUpdateRunner {
        val updatesDir = Files.createTempDirectory("plix-settings-update").toFile()
        return SettingsUpdateRunner(
            api = api,
            installedVersionCode = { 1 },
            deviceSdk = { 28 },
            downloader = ApkDownloader(api, updatesDir),
            installer =
                object : TvApkInstaller {
                    override fun canRequestPackageInstalls(): Boolean = true

                    override fun openUnknownSourcesSettings() {}

                    override fun install(apkFile: File): InstallAttempt = InstallAttempt.Started
                },
        )
    }
}