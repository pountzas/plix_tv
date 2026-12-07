import { vi } from 'vitest'

;(globalThis as { __DEV__?: boolean }).__DEV__ = false

const openURL = vi.fn(async (_url: string) => undefined)
const getItemAsync = vi.fn(async (_key: string) => null as string | null)

vi.mock('expo-linking', () => ({
  openURL: (url: string) => openURL(url),
}))

export { getItemAsync, openURL }

vi.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => getItemAsync(key),
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))