import { vi } from 'vitest'

;(globalThis as { __DEV__?: boolean }).__DEV__ = false

vi.mock('expo-linking', () => ({
  canOpenURL: async () => true,
  openURL: async () => undefined,
}))

vi.mock('expo-secure-store', () => ({
  getItemAsync: async () => null,
  setItemAsync: async () => undefined,
  deleteItemAsync: async () => undefined,
}))