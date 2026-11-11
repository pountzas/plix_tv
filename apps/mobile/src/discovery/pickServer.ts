export type DiscoveredService = {
  name: string
  host: string
  port: number
}

export const PLIX_SERVICE_TYPE = '_plix._tcp'

export function pickServer(services: DiscoveredService[]): DiscoveredService | undefined {
  return services.find((service) => service.name === 'Plix')
}
