package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue
import java.io.File
import java.nio.file.Files

class ApkDigestTest {
    @Test
    fun sha256Hex_knownVector() {
        val digest = sha256Hex("hello".encodeToByteArray())
        assertEquals("2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824", digest)
    }

    @Test
    fun apkMatchesManifest_acceptsMatchingFile() {
        val bytes = "fake-apk-content".encodeToByteArray()
        val dir = Files.createTempDirectory("plix-apk-digest").toFile()
        val file = File(dir, "plix-tv.apk")
        file.writeBytes(bytes)
        val hash = sha256Hex(bytes)
        assertTrue(apkMatchesManifest(file, hash, bytes.size.toLong()))
        dir.deleteRecursively()
    }

    @Test
    fun apkMatchesManifest_rejectsWrongHashOrSize() {
        val bytes = "fake-apk-content".encodeToByteArray()
        val dir = Files.createTempDirectory("plix-apk-digest").toFile()
        val file = File(dir, "plix-tv.apk")
        file.writeBytes(bytes)
        val hash = sha256Hex(bytes)
        assertFalse(apkMatchesManifest(file, "deadbeef", bytes.size.toLong()))
        assertFalse(apkMatchesManifest(file, hash, (bytes.size - 1).toLong()))
        dir.deleteRecursively()
    }
}