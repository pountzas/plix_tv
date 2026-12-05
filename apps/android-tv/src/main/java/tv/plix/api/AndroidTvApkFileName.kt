package tv.plix.api

private val SAFE_ANDROID_TV_APK_NAME = Regex("^[A-Za-z0-9._-]+\\.apk$")

fun isSafeAndroidTvApkFileName(fileName: String): Boolean {
    if (fileName.contains("..")) {
        return false
    }
    return SAFE_ANDROID_TV_APK_NAME.matches(fileName)
}