import type { TvPairPushBody } from '@plix/api'

export type TvPairListenSession = {
  listenUrl: string
  close: () => Promise<void>
}

export type TvPairListenHost = {
  startTvPairListen: (options: {
    secret: string
    expiresAtMs: number
    onPush: (body: TvPairPushBody) => Promise<void>
  }) => Promise<TvPairListenSession | null>
  getLanIPv4?: () => string | null
}