package tv.plix.updates

import tv.plix.api.PlixApi
import tv.plix.api.UpdateManifestDto

class SettingsUpdateRunner(
    private val api: PlixApi,
    private val installedVersionCode: () -> Long,
    private val deviceSdk: () -> Int,
    private val downloader: ApkDownloader,
    private val installer: TvApkInstaller,
) {
    suspend fun checkForUpdates(): SettingsUpdateEvent {
        return try {
            val manifest = api.getAndroidTvUpdateManifest()
            val evaluation =
                evaluateAndroidTvUpdate(
                    manifest,
                    installedVersionCode(),
                    deviceSdk(),
                )
            SettingsUpdateEvent.CheckResult(evaluation, manifest)
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            SettingsUpdateEvent.CheckFailed(error.message ?: "Could not check for updates.")
        }
    }

    suspend fun downloadAndInstall(
        manifest: UpdateManifestDto,
        onProgress: (downloadedBytes: Long, totalBytes: Long) -> Unit,
    ): SettingsUpdateEvent {
        return try {
            val apkFile =
                downloader.downloadVerified(
                    manifest = manifest,
                    onProgress = onProgress,
                )
            if (apkFile == null) {
                SettingsUpdateEvent.DownloadAndInstallFailed(
                    "Update ${manifest.versionName} failed verification and was discarded.",
                )
            } else {
                when (val attempt = installer.install(apkFile)) {
                    InstallAttempt.NeedsUnknownSources ->
                        SettingsUpdateEvent.DownloadAndInstallFailed(
                            "Allow Plix TV to install updates, then try again.",
                        )
                    InstallAttempt.SignerMismatch -> {
                        apkFile.delete()
                        SettingsUpdateEvent.DownloadAndInstallFailed(
                            "Update ${manifest.versionName} was rejected (signing certificate mismatch).",
                        )
                    }
                    InstallAttempt.Started ->
                        SettingsUpdateEvent.InstallStarted(
                            versionName = manifest.versionName,
                            statusMessage =
                                "Update ${manifest.versionName} is ready — confirm the system install prompt.",
                        )
                }
            }
        } catch (cancelled: kotlinx.coroutines.CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            SettingsUpdateEvent.DownloadAndInstallFailed(
                error.message ?: "Could not download the update.",
            )
        }
    }
}