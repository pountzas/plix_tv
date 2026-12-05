package tv.plix.updates

import tv.plix.api.UpdateManifestDto

sealed interface UpdateEvaluation {
    data object NoManifest : UpdateEvaluation

    data object UpToDate : UpdateEvaluation

    data object SdkTooLow : UpdateEvaluation

    data class Ready(val manifest: UpdateManifestDto) : UpdateEvaluation
}

fun evaluateAndroidTvUpdate(
    manifest: UpdateManifestDto?,
    installedVersionCode: Long,
    deviceSdk: Int,
): UpdateEvaluation {
    if (manifest == null) {
        return UpdateEvaluation.NoManifest
    }
    if (deviceSdk < manifest.minSdk) {
        return UpdateEvaluation.SdkTooLow
    }
    if (manifest.versionCode <= installedVersionCode) {
        return UpdateEvaluation.UpToDate
    }
    return UpdateEvaluation.Ready(manifest)
}