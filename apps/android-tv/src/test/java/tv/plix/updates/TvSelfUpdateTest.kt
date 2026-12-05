package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import kotlinx.coroutines.test.runTest
import tv.plix.api.PairingComplete
import tv.plix.api.UpdateManifestDto
import tv.plix.pairing.FakePlixApi
import java.io.File
import java.nio.file.Files

class TvSelfUpdateTest {
    private val manifest =
        UpdateManifestDto(
            versionName = "0.5.0",
            versionCode = 99,
            sha256 = "",
            size = 0,
            fileName = "plix-tv.apk",
            minSdk = 23,
        )

    @Test
    fun runUpdate_noManifest_returnsNoUpdate() = runTest {
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        val runner = runner(api = api, updatesDir = tempUpdatesDir())
        assertEquals(TvSelfUpdateOutcome.NoUpdate, runner.runUpdate())
    }

    @Test
    fun runUpdate_upToDate_returnsNoUpdate() = runTest {
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest = manifest.copy(versionCode = 5)
        val runner =
            runner(
                api = api,
                installedVersionCode = 5,
                updatesDir = tempUpdatesDir(),
            )
        assertEquals(TvSelfUpdateOutcome.NoUpdate, runner.runUpdate())
    }

    @Test
    fun runUpdate_hashMismatch_returnsDownloadFailed() = runTest {
        val bytes = "broken".encodeToByteArray()
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest =
            manifest.copy(
                sha256 = sha256Hex("good".encodeToByteArray()),
                size = bytes.size.toLong(),
            )
        api.apkBytes = bytes
        val runner =
            runner(
                api = api,
                installedVersionCode = 1,
                updatesDir = tempUpdatesDir(),
            )
        val outcome = runner.runUpdate()
        assertIs<TvSelfUpdateOutcome.DownloadFailed>(outcome)
        assertEquals("0.5.0", outcome.manifestVersion)
    }

    @Test
    fun runUpdate_verifiedApk_startsInstall() = runTest {
        val bytes = "good-apk".encodeToByteArray()
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest =
            manifest.copy(
                sha256 = sha256Hex(bytes),
                size = bytes.size.toLong(),
            )
        api.apkBytes = bytes
        val runner =
            runner(
                api = api,
                installedVersionCode = 1,
                updatesDir = tempUpdatesDir(),
                installAttempt = InstallAttempt.Started,
            )
        val outcome = runner.runUpdate()
        assertEquals(TvSelfUpdateOutcome.Installing("0.5.0"), outcome)
    }

    @Test
    fun runUpdate_signerMismatch_returnsSignerMismatch() = runTest {
        val bytes = "good-apk".encodeToByteArray()
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest =
            manifest.copy(
                sha256 = sha256Hex(bytes),
                size = bytes.size.toLong(),
            )
        api.apkBytes = bytes
        val runner =
            runner(
                api = api,
                installedVersionCode = 1,
                updatesDir = tempUpdatesDir(),
                installAttempt = InstallAttempt.SignerMismatch,
            )
        assertEquals(TvSelfUpdateOutcome.SignerMismatch("0.5.0"), runner.runUpdate())
    }

    @Test
    fun runIfDue_skipsWhenCheckedRecently() = runTest {
        val api = FakePlixApi(PairingComplete("d", "t", "c"))
        api.androidTvUpdateManifest = manifest
        val runner =
            runner(
                api = api,
                updatesDir = tempUpdatesDir(),
                checkPrefs =
                    object : UpdateCheckSchedule {
                        override fun shouldCheck(nowEpochMs: Long): Boolean = false

                        override fun recordCheck(nowEpochMs: Long) {}
                    },
            )
        assertEquals(TvSelfUpdateOutcome.NoCheckNeeded, runner.runIfDue())
    }

    private fun runner(
        api: FakePlixApi,
        installedVersionCode: Long = 1,
        deviceSdk: Int = 28,
        updatesDir: File,
        checkPrefs: UpdateCheckSchedule? = null,
        installAttempt: InstallAttempt = InstallAttempt.Started,
    ): TvSelfUpdate =
        TvSelfUpdate(
            api = api,
            installedVersionCode = { installedVersionCode },
            deviceSdk = { deviceSdk },
            downloader = ApkDownloader(api, updatesDir),
            installer =
                object : TvApkInstaller {
                    override fun canRequestPackageInstalls(): Boolean = true

                    override fun openUnknownSourcesSettings() {}

                    override fun install(apkFile: File): InstallAttempt = installAttempt
                },
            checkPrefs = checkPrefs,
            nowEpochMs = { 1_700_000_000_000L },
        )

    private fun tempUpdatesDir(): File = Files.createTempDirectory("plix-tv-updates").toFile()
}