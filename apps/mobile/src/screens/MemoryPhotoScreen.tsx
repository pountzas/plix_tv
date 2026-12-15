import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { loadPairing, type KeyValueStore, type StoredPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { StateView } from '../components/StateView'
import { colors, fonts, spacing, typography } from '../theme/tokens'
import { memoryStreamSource } from './memoriesBrowse'

type MemoryPhotoScreenProps = {
  memoryId: string
  onBack: () => void
  onNeedPair: () => void
  store?: KeyValueStore
}

export function MemoryPhotoScreen({
  memoryId,
  onBack,
  onNeedPair,
  store,
}: MemoryPhotoScreenProps) {
  const insets = useSafeAreaInsets()
  const [pairing, setPairing] = useState<StoredPairing | null | undefined>(undefined)
  const [loadFailed, setLoadFailed] = useState(false)

  const pairingLoadAliveRef = useRef(true)
  useEffect(() => {
    pairingLoadAliveRef.current = true
    void (async () => {
      const kv = store ?? createSecureStoreAdapter()
      const loaded = await loadPairing(kv)
      if (!pairingLoadAliveRef.current) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        setPairing(null)
        return
      }
      setPairing(loaded)
    })()
    return () => {
      pairingLoadAliveRef.current = false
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
    return null
  }

  const source = memoryStreamSource(memoryId, pairing)

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={8}
        >
          <Text style={styles.backLabel}>Back</Text>
        </Pressable>
      </View>
      {loadFailed ? (
        <StateView title="Couldn't load photo" body="Try again from Memories." />
      ) : (
        <Image
          source={source}
          style={styles.photo}
          accessibilityRole="image"
          resizeMode="contain"
          onError={() => { setLoadFailed(true); }}
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  header: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  backLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.accent,
    fontWeight: '600',
  },
  photo: {
    flex: 1,
    width: '100%',
  },
})