package tv.plix.discovery

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo

class PlixNsdBrowser(
    context: Context,
    private val onUrl: (String) -> Unit,
) {
    private val nsd = context.getSystemService(NsdManager::class.java)
    private val listener =
        object : NsdManager.DiscoveryListener {
            override fun onDiscoveryStarted(serviceType: String) = Unit

            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) = Unit

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) = Unit

            override fun onDiscoveryStopped(serviceType: String) = Unit

            override fun onServiceLost(serviceInfo: NsdServiceInfo) = Unit

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                nsd.resolveService(
                    serviceInfo,
                    object : NsdManager.ResolveListener {
                        override fun onResolveFailed(info: NsdServiceInfo, errorCode: Int) = Unit

                        override fun onServiceResolved(info: NsdServiceInfo) {
                            val host = info.host?.hostAddress ?: return
                            val records = "${info.serviceName}|$host|${info.port}|_plix._tcp"
                            browsePlix(records).firstOrNull()?.let(onUrl)
                        }
                    },
                )
            }
        }

    fun start() {
        nsd.discoverServices("_plix._tcp", NsdManager.PROTOCOL_DNS_SD, listener)
    }

    fun stop() {
        runCatching { nsd.stopServiceDiscovery(listener) }
    }
}
