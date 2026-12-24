import { vi } from 'vitest'

export function plixClientGreekFreeTvMocks() {
  return {
    listGreekFreeTvChannels: vi.fn().mockResolvedValue([]),
    putOfficialPageProgress: vi.fn().mockResolvedValue(undefined),
  }
}