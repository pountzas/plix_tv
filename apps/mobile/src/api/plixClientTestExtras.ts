import { vi } from 'vitest'

export const plixClientGreekFreeTvNotImplemented = {
  putOfficialPageProgress: (): Promise<void> =>
    Promise.reject(new Error('not implemented')),
  listGreekFreeTvChannels: (): Promise<[]> => Promise.resolve([]),
} as const

export function plixClientGreekFreeTvMocks() {
  return {
    putOfficialPageProgress: vi.fn().mockResolvedValue(undefined),
    listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
  }
}