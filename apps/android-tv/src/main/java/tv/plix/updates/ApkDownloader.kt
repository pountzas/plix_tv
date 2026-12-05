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
    suspend fun downloadVerified(
        manifest: UpdateManifestDto,
        onProgress: ((downloadedBytes: Long, totalBytes: Long) -> Unit)? = null,
    ): File? {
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
        val totalBytes = manifest.size.coerceAtLeast(0L)
        val progressThrottle =
            onProgress?.let { callback ->
                DownloadProgressThrottle(callback)
            }
        progressThrottle?.report(0L, totalBytes, force = true)
        destination.outputStream().use { output ->
            val counting =
                object : java.io.OutputStream() {
                    var downloaded = 0L

                    override fun write(b: Int) {
                        output.write(b)
                        downloaded += 1
                        progressThrottle?.report(downloaded, totalBytes)
                    }

                    override fun write(b: ByteArray, off: Int, len: Int) {
                        output.write(b, off, len)
                        downloaded += len
                        progressThrottle?.report(downloaded, totalBytes)
                    }

                    override fun flush() {
                        output.flush()
                    }

                    override fun close() {
                        output.close()
                    }
                }
            api.downloadAndroidTvApk(manifest.fileName, counting)
        }
        progressThrottle?.report(totalBytes, totalBytes, force = true)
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