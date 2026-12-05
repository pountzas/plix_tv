package tv.plix.updates

import android.content.pm.PackageManager
import android.content.pm.SigningInfo
import android.os.Build

fun signingCertificateDigestsMatch(installed: List<ByteArray>, archive: List<ByteArray>): Boolean {
    if (installed.isEmpty() || archive.isEmpty()) {
        return false
    }
    val installedDigests = installed.map(::sha256Hex).sorted()
    val archiveDigests = archive.map(::sha256Hex).sorted()
    return installedDigests == archiveDigests
}

@Suppress("DEPRECATION")
fun readInstalledSigningCertificates(packageManager: PackageManager, packageName: String): List<ByteArray> {
    val flags =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            PackageManager.GET_SIGNATURES
        }
    val packageInfo = packageManager.getPackageInfo(packageName, flags)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val signingInfo: SigningInfo = packageInfo.signingInfo ?: return emptyList()
        return if (signingInfo.hasMultipleSigners()) {
            signingInfo.apkContentsSigners.map { it.toByteArray() }
        } else {
            signingInfo.signingCertificateHistory.map { it.toByteArray() }
        }
    }
    val signatures = packageInfo.signatures ?: return emptyList()
    return signatures.map { it.toByteArray() }
}

@Suppress("DEPRECATION")
fun readArchiveSigningCertificates(packageManager: PackageManager, apkPath: String): List<ByteArray> {
    val flags =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            PackageManager.GET_SIGNATURES
        }
    val archiveInfo =
        packageManager.getPackageArchiveInfo(apkPath, flags)
            ?: return emptyList()
    archiveInfo.applicationInfo?.let { appInfo ->
        appInfo.sourceDir = apkPath
        appInfo.publicSourceDir = apkPath
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        val signingInfo: SigningInfo = archiveInfo.signingInfo ?: return emptyList()
        return if (signingInfo.hasMultipleSigners()) {
            signingInfo.apkContentsSigners.map { it.toByteArray() }
        } else {
            signingInfo.signingCertificateHistory.map { it.toByteArray() }
        }
    }
    val signatures = archiveInfo.signatures ?: return emptyList()
    return signatures.map { it.toByteArray() }
}