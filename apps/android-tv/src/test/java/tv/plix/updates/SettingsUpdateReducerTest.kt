package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertIs
import tv.plix.api.UpdateManifestDto

class SettingsUpdateReducerTest {
    private val context =
        SettingsUpdateContext(
            installedVersionName = "0.4.0",
            installedVersionCode = 10,
            canInstallUnknownApps = true,
        )
    private val manifest =
        UpdateManifestDto(
            versionName = "0.5.0",
            versionCode = 42,
            sha256 = "abc",
            size = 1_000,
            fileName = "plix-tv.apk",
            minSdk = 23,
            releaseNotes = "Bug fixes",
        )

    @Test
    fun checkRequested_movesIdleToChecking() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Idle(context),
                SettingsUpdateEvent.CheckRequested,
            )
        assertEquals(SettingsUpdateUiState.Checking(context), next)
    }

    @Test
    fun checkResult_ready_movesToAvailable() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Checking(context),
                SettingsUpdateEvent.CheckResult(UpdateEvaluation.Ready(manifest), manifest),
            )
        val available = assertIs<SettingsUpdateUiState.Available>(next)
        assertEquals("0.5.0", available.versionName)
        assertEquals(42, available.versionCode)
        assertEquals("Bug fixes", available.releaseNotes)
    }

    @Test
    fun checkResult_upToDate_movesToUpToDate() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Checking(context),
                SettingsUpdateEvent.CheckResult(UpdateEvaluation.UpToDate, manifest),
            )
        assertEquals(SettingsUpdateUiState.UpToDate(context), next)
    }

    @Test
    fun checkResult_sdkTooLow_movesToError() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Checking(context),
                SettingsUpdateEvent.CheckResult(UpdateEvaluation.SdkTooLow, manifest),
            )
        val error = assertIs<SettingsUpdateUiState.Error>(next)
        assertEquals("This TV is too old for the published update.", error.message)
    }

    @Test
    fun checkFailed_movesToError() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Checking(context),
                SettingsUpdateEvent.CheckFailed("offline"),
            )
        assertEquals(SettingsUpdateUiState.Error(context, "offline"), next)
    }

    @Test
    fun downloadRequested_movesAvailableToDownloading() {
        val available =
            SettingsUpdateUiState.Available(
                context = context,
                manifest = manifest,
            )
        val next =
            reduceSettingsUpdate(
                available,
                SettingsUpdateEvent.DownloadAndInstallRequested,
            )
        val downloading = assertIs<SettingsUpdateUiState.Downloading>(next)
        assertEquals("0.5.0", downloading.versionName)
        assertEquals(0L, downloading.downloadedBytes)
        assertEquals(1_000L, downloading.totalBytes)
    }

    @Test
    fun downloadProgress_updatesFraction() {
        val downloading =
            SettingsUpdateUiState.Downloading(
                context = context,
                versionName = "0.5.0",
                downloadedBytes = 250,
                totalBytes = 1_000,
            )
        val next =
            reduceSettingsUpdate(
                downloading,
                SettingsUpdateEvent.DownloadProgress(downloadedBytes = 500, totalBytes = 1_000),
            )
        val updated = assertIs<SettingsUpdateUiState.Downloading>(next)
        assertEquals(500L, updated.downloadedBytes)
        assertEquals(0.5f, updated.progress)
    }

    @Test
    fun installStarted_movesDownloadingToReady() {
        val downloading =
            SettingsUpdateUiState.Downloading(
                context = context,
                versionName = "0.5.0",
                downloadedBytes = 1_000,
                totalBytes = 1_000,
            )
        val next =
            reduceSettingsUpdate(
                downloading,
                SettingsUpdateEvent.InstallStarted(
                    versionName = "0.5.0",
                    statusMessage = "Confirm the system install prompt.",
                ),
            )
        val ready = assertIs<SettingsUpdateUiState.Ready>(next)
        assertEquals("Confirm the system install prompt.", ready.statusMessage)
    }

    @Test
    fun downloadFailed_movesToError() {
        val downloading =
            SettingsUpdateUiState.Downloading(
                context = context,
                versionName = "0.5.0",
                downloadedBytes = 0,
                totalBytes = 1_000,
            )
        val next =
            reduceSettingsUpdate(
                downloading,
                SettingsUpdateEvent.DownloadAndInstallFailed("hash mismatch"),
            )
        assertEquals(SettingsUpdateUiState.Error(context, "hash mismatch"), next)
    }

    @Test
    fun permissionChanged_updatesContextOnIdle() {
        val next =
            reduceSettingsUpdate(
                SettingsUpdateUiState.Idle(context),
                SettingsUpdateEvent.PermissionChanged(canInstallUnknownApps = false),
            )
        assertEquals(
            SettingsUpdateUiState.Idle(context.copy(canInstallUnknownApps = false)),
            next,
        )
    }
}