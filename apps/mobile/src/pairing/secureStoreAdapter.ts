import * as SecureStore from 'expo-secure-store'
import type { KeyValueStore } from './pairingStore'

export function createSecureStoreAdapter(): KeyValueStore {
  return {
    getItem: (key) => SecureStore.getItemAsync(key),
    setItem: (key, value) => SecureStore.setItemAsync(key, value),
    deleteItem: (key) => SecureStore.deleteItemAsync(key),
  }
}
