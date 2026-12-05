import { pickServer, serverBaseUrl, type DiscoveredService } from './pickServer'

function parseRecordLine(line: string): DiscoveredService | undefined {
  const trimmed = line.trim()
  if (trimmed.length === 0) {
    return undefined
  }
  const parts = trimmed.split('|')
  if (parts.length !== 4) {
    return undefined
  }
  const [name, host, portText, serviceType] = parts
  const port = Number(portText)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return undefined
  }
  return {
    name,
    host,
    port,
    serviceType: serviceType.replace(/\.+$/, ''),
  }
}

export function browsePlix(records: string): string[] {
  return records
    .split(/\r?\n/)
    .map(parseRecordLine)
    .filter((service): service is DiscoveredService => service !== undefined)
    .filter((service) => pickServer([service]) !== undefined)
    .map(serverBaseUrl)
}
