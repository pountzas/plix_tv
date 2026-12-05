package tv.plix.updates

import kotlin.test.Test
import kotlin.test.assertEquals
import tv.plix.api.UpdateManifestDto

class UpdateCheckerTest {
    private val sampleManifest =
        UpdateManifestDto(
            versionName = "0.5.0",
            versionCode = 42,
            sha256 = "abc",
            size = 10,
            fileName = "plix-tv.apk",
            minSdk = 23,
        )

    @Test
    fun evaluate_nullManifest_isNoManifest() {
        assertEquals(UpdateEvaluation.NoManifest, evaluateAndroidTvUpdate(null, 1, 28))
    }

    @Test
    fun evaluate_sameVersionCode_isUpToDate() {
        assertEquals(
            UpdateEvaluation.UpToDate,
            evaluateAndroidTvUpdate(sampleManifest, installedVersionCode = 42, deviceSdk = 28),
        )
    }

    @Test
    fun evaluate_lowerServerVersionCode_isUpToDate() {
        assertEquals(
            UpdateEvaluation.UpToDate,
            evaluateAndroidTvUpdate(sampleManifest.copy(versionCode = 10), installedVersionCode = 11, deviceSdk = 28),
        )
    }

    @Test
    fun evaluate_deviceSdkBelowMin_isSdkTooLow() {
        assertEquals(
            UpdateEvaluation.SdkTooLow,
            evaluateAndroidTvUpdate(sampleManifest, installedVersionCode = 1, deviceSdk = 22),
        )
    }

    @Test
    fun evaluate_higherVersionCode_isReady() {
        assertEquals(
            UpdateEvaluation.Ready(sampleManifest),
            evaluateAndroidTvUpdate(sampleManifest, installedVersionCode = 41, deviceSdk = 28),
        )
    }
}