import Zeroconf from 'react-native-zeroconf'
import { PLIX_SERVICE_TYPE, pickServer, type DiscoveredService } from './pickServer'

type ResolvedService = {
  name?: string
  host?: string
  port?: number
  addresses?: string[]
  type?: string
}

export function browseLan(timeoutMs = 2000): Promise<DiscoveredService[]> {
  return new Promise((resolve) => {
    const zeroconf = new Zeroconf()
    const found: DiscoveredService[] = []
    const finish = () => {
      zeroconf.stop()
      zeroconf.removeDeviceListeners()
      resolve(found)
    }
    const timer = setTimeout(finish, timeoutMs)
    zeroconf.on('resolved', (service: ResolvedService) => {
      const host = service.host ?? service.addresses?.[0]
      if (!service.name || !host || service.port === undefined) {
        return
      }
      const candidate: DiscoveredService = {
        name: service.name,
        host,
        port: service.port,
        serviceType: (service.type ?? PLIX_SERVICE_TYPE).replace(/\.+$/, ''),
      }
      if (pickServer([candidate])) {
        found.push(candidate)
      }
    })
    zeroconf.scan({
      type: PLIX_SERVICE_TYPE,
      protocol: 'tcp',
      domain: 'local.',
    })
    zeroconf.on('error', () => {
      clearTimeout(timer)
      finish()
    })
  })
}
