import { vi } from 'vitest'

;(globalThis as { __DEV__?: boolean }).__DEV__ = false

const openURL = vi.fn((_url: string) => Promise.resolve(undefined))
const getItemAsync = vi.fn((_key: string) => Promise.resolve(null as string | null))

vi.mock('expo-linking', () => ({
  openURL: (url: string) => openURL(url),
}))

export { getItemAsync, openURL }

vi.mock('expo-secure-store', () => ({
  getItemAsync: (key: string) => getItemAsync(key),
  setItemAsync: () => Promise.resolve(undefined),
  deleteItemAsync: () => Promise.resolve(undefined),
}))