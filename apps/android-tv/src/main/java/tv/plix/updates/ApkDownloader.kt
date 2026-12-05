package tv.plix.updates

import tv.plix.api.PlixApi
import tv.plix.api.UpdateManifestDto
import tv.plix.api.isSafeAndroidTvApkFileName
import java.io.File

const val LOCAL_UPDATE_APK_FILE = "plix-tv-update.apk"

class ApkDownloader(
    private val api: PlixApi,
    private val updatesDir: File,
) {
    suspend fun downloadVerified(manifest: UpdateManifestDto): File? {
        if (!isSafeAndroidTvApkFileName(manifest.fileName)) {
            return null
        }
        updatesDir.mkdirs()
        val destination = File(updatesDir, LOCAL_UPDATE_APK_FILE)
        if (!destination.isInsideDirectory(updatesDir)) {
            return null
        }
        if (destination.exists()) {
            destination.delete()
        }
        destination.outputStream().use { output ->
            api.downloadAndroidTvApk(manifest.fileName, output)
        }
        if (!apkMatchesManifest(destination, manifest.sha256, manifest.size)) {
            destination.delete()
            return null
        }
        return destination
    }
}

internal fun File.isInsideDirectory(directory: File): Boolean {
    val base = directory.canonicalPath + File.separator
    return canonicalPath.startsWith(base)
}