import { createServer, type Server } from 'node:http'
import { networkInterfaces } from 'node:os'
import {
  handleTvPairListenHttpRequest,
  type TvPairListenHandlerOptions,
} from '../../pairing/tvQr/tvPairListenHttp'

export type TvPairListenServer = {
  listenUrl: string
  close: () => Promise<void>
}

function pickLanIPv4(): string | null {
  const nets = networkInterfaces()
  for (const name of Object.keys(nets)) {
    const entries = nets[name]
    if (!entries) {
      continue
    }
    for (const entry of entries) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address
      }
    }
  }
  return null
}

export async function startTvPairListenServer(
  options: TvPairListenHandlerOptions & { host?: string; lanIp?: string },
): Promise<TvPairListenServer> {
  const host = options.host ?? '0.0.0.0'
  const lanIp = options.lanIp ?? pickLanIPv4() ?? '127.0.0.1'
  const session = options.session ?? { pushConsumed: false }
  const handlerOptions: TvPairListenHandlerOptions = { ...options, session }
  const server: Server = createServer((req, res) => {
    handleTvPairListenHttpRequest(req, res, handlerOptions)
  })
  await new Promise<void>((resolve, reject) => {
    server.listen(0, host, () => {
      resolve()
    })
    server.on('error', reject)
  })
  const address = server.address()
  const port =
    typeof address === 'object' && address !== null ? address.port : 0
  const listenUrl = `http://${lanIp}:${port}/pair`
  return {
    listenUrl,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error)
            return
          }
          resolve()
        })
      }),
  }
}