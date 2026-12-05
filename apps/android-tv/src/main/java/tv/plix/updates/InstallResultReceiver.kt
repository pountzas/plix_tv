package tv.plix.updates

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.util.Log

class InstallResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != ACTION) {
            return
        }
        val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE).orEmpty()
        if (status == PackageInstaller.STATUS_SUCCESS) {
            Log.i(TAG, "TV self-update install succeeded")
        } else {
            Log.w(TAG, "TV self-update install ${installStatusLabel(status)}: $message")
        }
    }

    companion object {
        const val ACTION = "tv.plix.updates.INSTALL_RESULT"
        private const val TAG = "PlixTvUpdate"
    }
}