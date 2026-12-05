package tv.plix.updates

import java.io.File

interface TvApkInstaller {
    fun canRequestPackageInstalls(): Boolean

    fun openUnknownSourcesSettings()

    fun install(apkFile: File): InstallAttempt
}