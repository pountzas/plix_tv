package tv.plix.updates

import tv.plix.api.PlixApi
import tv.plix.api.UpdateManifestDto
import java.io.File

class ApkDownloader(
    private val api: PlixApi,
    private val updatesDir: File,
) {
    suspend fun downloadVerified(manifest: UpdateManifestDto): File? {
        val destination = File(updatesDir, manifest.fileName)
        updatesDir.mkdirs()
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