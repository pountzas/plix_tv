import { vi } from 'vitest'

;(globalThis as { __DEV__?: boolean }).__DEV__ = false

const openURL = vi.fn(async () => undefined)

vi.mock('expo-linking', () => ({
  canOpenURL: async () => true,
  openURL: (...args: [string]) => openURL(...args),
}))

export { openURL }

vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))