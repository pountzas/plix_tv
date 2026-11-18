export type DiscoveredService = {
  name: string
  host: string
  port: number
  serviceType: string
}

export const PLIX_SERVICE_TYPE = '_plix._tcp'

const PLIX_INSTANCE = /^Plix( \(\d+\))?$/

export function pickServer(services: DiscoveredService[]): DiscoveredService | undefined {
  return services.find(
    (service) => service.serviceType === PLIX_SERVICE_TYPE && PLIX_INSTANCE.test(service.name),
  )
}

export function serverBaseUrl(service: DiscoveredService): string {
  return `https://${service.host}:${service.port}`
}

export async function discoverServerUrl(
  browse: () => Promise<DiscoveredService[]>,
): Promise<string | undefined> {
  const picked = pickServer(await browse())
  return picked ? serverBaseUrl(picked) : undefined
}
