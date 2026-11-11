package tv.plix.pairing

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class PrefsTokenStore(context: Context) : TokenStore {
    private val appContext = context.applicationContext
    private val prefs =
        EncryptedSharedPreferences.create(
            appContext,
            PREFS,
            MasterKey.Builder(appContext)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build(),
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
        )

    override fun save(device: StoredDevice) {
        prefs.edit()
            .putString(KEY_BASE_URL, device.baseUrl)
            .putString(KEY_TOKEN, device.token)
            .putString(KEY_DEVICE_ID, device.deviceId)
            .apply()
    }

    override fun read(): StoredDevice? {
        val baseUrl = prefs.getString(KEY_BASE_URL, null)
        val token = prefs.getString(KEY_TOKEN, null)
        val deviceId = prefs.getString(KEY_DEVICE_ID, null)
        if (baseUrl.isNullOrBlank() || token.isNullOrBlank() || deviceId.isNullOrBlank()) {
            return null
        }
        return StoredDevice(baseUrl = baseUrl, token = token, deviceId = deviceId)
    }

    override fun clear() {
        prefs.edit().clear().apply()
    }

    companion object {
        private const val PREFS = "plix_tv"
        private const val KEY_BASE_URL = "base_url"
        private const val KEY_TOKEN = "device_token"
        private const val KEY_DEVICE_ID = "device_id"
    }
}
