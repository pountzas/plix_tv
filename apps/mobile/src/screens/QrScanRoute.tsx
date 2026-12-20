import { useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { loadPairing, type KeyValueStore, type StoredPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import type { QrScanKind } from '../navigation/appScreen'
import type { ServerPinFormPatch } from '../pairing/applyServerPinQr'
import { colors } from '../theme/tokens'
import { QrScanScreen } from './QrScanScreen'

type QrScanRouteProps = {
  kind: QrScanKind
  onCancel: () => void
  onTvSetupComplete: () => void
  onServerPinScanned: (patch: ServerPinFormPatch) => void
  onNeedPair: () => void
  store?: KeyValueStore
}

export function QrScanRoute({
  kind,
  onCancel,
  onTvSetupComplete,
  onServerPinScanned,
  onNeedPair,
  store,
}: QrScanRouteProps) {
  const [pairing, setPairing] = useState<StoredPairing | null | undefined>(undefined)

  useEffect(() => {
    let alive = true
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (!alive) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      alive = false
    }
  }, [onNeedPair, store])

  if (pairing === undefined) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  if (pairing === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  return (
    <QrScanScreen
      mode={kind}
      pairing={pairing}
      onCancel={onCancel}
      onTvSetupComplete={onTvSetupComplete}
      onServerPinScanned={onServerPinScanned}
    />
  )
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
})