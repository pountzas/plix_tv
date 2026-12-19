import type { TvSetupQrPayload } from '@plix/api'

export type StartPairingClient = {
  startPairing: () => Promise<{ pin: string }>
}

export type PushTvSetupInput = {
  payload: TvSetupQrPayload
  baseUrl: string
  client: StartPairingClient
  fetchImpl?: typeof fetch
  certSha256?: string
}

export async function pushTvSetupFromPhone(input: PushTvSetupInput): Promise<void> {
  const started = await input.client.startPairing()
  const fetchFn = input.fetchImpl ?? fetch
  const body: Record<string, string> = {
    secret: input.payload.secret,
    baseUrl: input.baseUrl.replace(/\/$/, ''),
    pin: started.pin,
  }
  if (input.certSha256) {
    body.certSha256 = input.certSha256
  }
  const response = await fetchFn(input.payload.listenUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok && response.status !== 204) {
    throw new Error(`TV push failed (${response.status})`)
  }
}