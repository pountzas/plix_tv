package tv.plix.updates

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import android.os.Build
import android.provider.Settings
import java.io.File

sealed interface InstallAttempt {
    data object Started : InstallAttempt

    data object NeedsUnknownSources : InstallAttempt

    data object SignerMismatch : InstallAttempt
}

class ApkInstaller(
    private val context: Context,
    private val packageName: String,
) : TvApkInstaller {
    override fun canRequestPackageInstalls(): Boolean =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.packageManager.canRequestPackageInstalls()
        } else {
            true
        }

    override fun openUnknownSourcesSettings() {
        val intent =
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
                    data = Uri.parse("package:$packageName")
                }
            } else {
                @Suppress("DEPRECATION")
                Intent(Settings.ACTION_SECURITY_SETTINGS)
            }.apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
        context.startActivity(intent)
    }

    fun signingMatches(apkFile: File): Boolean {
        val packageManager = context.packageManager
        val installed = readInstalledSigningCertificates(packageManager, packageName)
        val archive = readArchiveSigningCertificates(packageManager, apkFile.absolutePath)
        return signingCertificateDigestsMatch(installed, archive)
    }

    override fun install(apkFile: File): InstallAttempt {
        if (!canRequestPackageInstalls()) {
            return InstallAttempt.NeedsUnknownSources
        }
        if (!signingMatches(apkFile)) {
            return InstallAttempt.SignerMismatch
        }
        val packageInstaller = context.packageManager.packageInstaller
        val params =
            PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL).apply {
                setAppPackageName(packageName)
            }
        val sessionId = packageInstaller.createSession(params)
        val session = packageInstaller.openSession(sessionId)
        apkFile.inputStream().use { input ->
            session.openWrite("base", 0, apkFile.length()).use { output ->
                input.copyTo(output)
                session.fsync(output)
            }
        }
        val callbackIntent =
            Intent(context, InstallResultReceiver::class.java).apply {
                action = InstallResultReceiver.ACTION
            }
        val pendingIntent =
            PendingIntent.getBroadcast(
                context,
                sessionId,
                callbackIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or pendingImmutableFlag(),
            )
        session.commit(pendingIntent.intentSender)
        session.close()
        return InstallAttempt.Started
    }

    private fun pendingImmutableFlag(): Int =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            PendingIntent.FLAG_IMMUTABLE
        } else {
            0
        }
}

fun installStatusLabel(status: Int): String =
    when (status) {
        PackageInstaller.STATUS_SUCCESS -> "success"
        PackageInstaller.STATUS_FAILURE -> "failure"
        PackageInstaller.STATUS_FAILURE_ABORTED -> "aborted"
        PackageInstaller.STATUS_FAILURE_BLOCKED -> "blocked"
        PackageInstaller.STATUS_FAILURE_CONFLICT -> "conflict"
        PackageInstaller.STATUS_FAILURE_INCOMPATIBLE -> "incompatible"
        PackageInstaller.STATUS_FAILURE_INVALID -> "invalid"
        PackageInstaller.STATUS_FAILURE_STORAGE -> "storage"
        PackageInstaller.STATUS_PENDING_USER_ACTION -> "pending_user_action"
        else -> "unknown"
    }