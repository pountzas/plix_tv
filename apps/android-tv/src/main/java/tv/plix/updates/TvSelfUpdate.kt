package tv.plix.updates

import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import tv.plix.api.PlixApi
import java.io.File

sealed interface TvSelfUpdateOutcome {
    data object NoCheckNeeded : TvSelfUpdateOutcome

    data object NoUpdate : TvSelfUpdateOutcome

    data object SdkTooLow : TvSelfUpdateOutcome

    data class DownloadFailed(val manifestVersion: String) : TvSelfUpdateOutcome

    data class SignerMismatch(val manifestVersion: String) : TvSelfUpdateOutcome

    data object NeedsUnknownSources : TvSelfUpdateOutcome

    data class Installing(val manifestVersion: String) : TvSelfUpdateOutcome
}

class TvSelfUpdate(
    private val api: PlixApi,
    private val installedVersionCode: () -> Long,
    private val deviceSdk: () -> Int,
    private val downloader: ApkDownloader,
    private val installer: TvApkInstaller,
    private val nowEpochMs: () -> Long = { System.currentTimeMillis() },
    private val checkPrefs: UpdateCheckSchedule? = null,
) {
    suspend fun runIfDue(recordCheck: Boolean = true): TvSelfUpdateOutcome {
        val prefs = checkPrefs
        if (prefs != null && !prefs.shouldCheck(nowEpochMs())) {
            return TvSelfUpdateOutcome.NoCheckNeeded
        }
        if (recordCheck && prefs != null) {
            prefs.recordCheck(nowEpochMs())
        }
        return runUpdate()
    }

    suspend fun runUpdate(): TvSelfUpdateOutcome {
        val manifest = api.getAndroidTvUpdateManifest()
        return when (val evaluation = evaluateAndroidTvUpdate(manifest, installedVersionCode(), deviceSdk())) {
            UpdateEvaluation.NoManifest,
            UpdateEvaluation.UpToDate,
            -> TvSelfUpdateOutcome.NoUpdate
            UpdateEvaluation.SdkTooLow -> TvSelfUpdateOutcome.SdkTooLow
            is UpdateEvaluation.Ready -> applyReadyUpdate(evaluation.manifest)
        }
    }

    private suspend fun applyReadyUpdate(manifest: tv.plix.api.UpdateManifestDto): TvSelfUpdateOutcome {
        val apkFile = downloader.downloadVerified(manifest)
        if (apkFile == null) {
            return TvSelfUpdateOutcome.DownloadFailed(manifest.versionName)
        }
        return when (val attempt = installer.install(apkFile)) {
            InstallAttempt.NeedsUnknownSources -> TvSelfUpdateOutcome.NeedsUnknownSources
            InstallAttempt.SignerMismatch -> {
                apkFile.delete()
                TvSelfUpdateOutcome.SignerMismatch(manifest.versionName)
            }
            InstallAttempt.Started -> TvSelfUpdateOutcome.Installing(manifest.versionName)
        }
    }
}

fun updateNoticeForOutcome(outcome: TvSelfUpdateOutcome): String? =
    when (outcome) {
        is TvSelfUpdateOutcome.Installing ->
            "Update ${outcome.manifestVersion} is ready — confirm the system install prompt."
        is TvSelfUpdateOutcome.NeedsUnknownSources ->
            "Allow Plix TV to install updates, then try again."
        is TvSelfUpdateOutcome.DownloadFailed ->
            "Update ${outcome.manifestVersion} failed verification and was discarded."
        is TvSelfUpdateOutcome.SignerMismatch ->
            "Update ${outcome.manifestVersion} was rejected (signing certificate mismatch)."
        TvSelfUpdateOutcome.SdkTooLow ->
            "This TV is too old for the published update."
        TvSelfUpdateOutcome.NoUpdate,
        TvSelfUpdateOutcome.NoCheckNeeded,
        -> null
    }

fun FileUpdatesDir(parent: File): File = File(parent, "updates")

@Suppress("DEPRECATION")
fun readInstalledVersionCode(context: Context): Long {
    val packageInfo =
        context.packageManager.getPackageInfo(context.packageName, PackageManager.GET_META_DATA)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        packageInfo.longVersionCode
    } else {
        packageInfo.versionCode.toLong()
    }
}