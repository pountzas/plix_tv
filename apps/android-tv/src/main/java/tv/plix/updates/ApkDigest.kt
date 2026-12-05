package tv.plix.updates

import java.io.File
import java.security.MessageDigest

fun sha256Hex(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256")
        .digest(bytes)
        .joinToString(separator = "") { byte -> "%02x".format(byte) }

fun sha256HexFile(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var read = input.read(buffer)
        while (read >= 0) {
            if (read > 0) {
                digest.update(buffer, 0, read)
            }
            read = input.read(buffer)
        }
    }
    return digest.digest().joinToString(separator = "") { byte -> "%02x".format(byte) }
}

fun apkMatchesManifest(file: File, expectedSha256: String, expectedSize: Long): Boolean {
    if (!file.isFile) {
        return false
    }
    if (file.length() != expectedSize) {
        return false
    }
    return sha256HexFile(file).equals(expectedSha256, ignoreCase = true)
}