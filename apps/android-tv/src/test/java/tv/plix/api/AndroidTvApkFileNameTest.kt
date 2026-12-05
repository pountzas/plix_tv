package tv.plix.api

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class AndroidTvApkFileNameTest {
    @Test
    fun isSafeAndroidTvApkFileName_acceptsSimpleApkNames() {
        assertTrue(isSafeAndroidTvApkFileName("plix-tv.apk"))
        assertTrue(isSafeAndroidTvApkFileName("Plix_TV-v1.2.apk"))
    }

    @Test
    fun isSafeAndroidTvApkFileName_rejectsTraversalAndInvalidNames() {
        assertFalse(isSafeAndroidTvApkFileName("../plix-tv.apk"))
        assertFalse(isSafeAndroidTvApkFileName("..%2Fplix-tv.apk"))
        assertFalse(isSafeAndroidTvApkFileName("subdir/plix-tv.apk"))
        assertFalse(isSafeAndroidTvApkFileName("plix-tv"))
    }
}