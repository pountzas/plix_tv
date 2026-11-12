import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import type { MediaKindDto } from './src/api/types'
import { loadPairing } from './src/pairing/pairingStore'
import { createSecureStoreAdapter } from './src/pairing/secureStoreAdapter'
import { browseLan } from './src/discovery/browseLan'
import { LibraryScreen } from './src/screens/LibraryScreen'
import { PairScreen } from './src/screens/PairScreen'
import { NowPlayingScreen } from './src/screens/NowPlayingScreen'
import { PlayerScreen } from './src/screens/PlayerScreen'

type AppScreen =
  | { name: 'boot' }
  | { name: 'pair' }
  | { name: 'library' }
  | { name: 'player'; mediaId: string; mediaKind: MediaKindDto }
  | { name: 'remote'; mediaId: string; mediaKind: MediaKindDto }

const queryClient = new QueryClient()

export default function App() {
  const [screen, setScreen] = useState<AppScreen>({ name: 'boot' })

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const pairing = await loadPairing(createSecureStoreAdapter())
      if (cancelled) {
        return
      }
      if (pairing === null) {
        setScreen({ name: 'pair' })
      } else {
        setScreen({ name: 'library' })
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const goPair = useCallback(() => setScreen({ name: 'pair' }), [])
  const goLibrary = useCallback(() => setScreen({ name: 'library' }), [])
  const playMedia = useCallback((mediaId: string, mediaKind: MediaKindDto) => {
    setScreen({ name: 'player', mediaId, mediaKind })
  }, [])
  const playOnTv = useCallback((mediaId: string, mediaKind: MediaKindDto) => {
    setScreen({ name: 'remote', mediaId, mediaKind })
  }, [])

  let body
  switch (screen.name) {
    case 'boot':
      body = (
        <View style={styles.centered}>
          <ActivityIndicator />
        </View>
      )
      break
    case 'pair':
      body = <PairScreen onPaired={goLibrary} browse={browseLan} />
      break
    case 'library':
      body = (
        <LibraryScreen
          onNeedPair={goPair}
          onPlay={playMedia}
          onPlayOnTv={playOnTv}
        />
      )
      break
    case 'player':
      body = (
        <PlayerScreen
          mediaId={screen.mediaId}
          mediaKind={screen.mediaKind}
          onBack={goLibrary}
          onNeedPair={goPair}
        />
      )
      break
    case 'remote':
      body = (
        <NowPlayingScreen
          mediaId={screen.mediaId}
          mediaKind={screen.mediaKind}
          onBack={goLibrary}
          onNeedPair={goPair}
        />
      )
      break
    default: {
      const _exhaustive: never = screen
      body = (
        <View style={styles.centered}>
          <ActivityIndicator />
        </View>
      )
      void _exhaustive
      break
    }
  }

  return (
    <QueryClientProvider client={queryClient}>
      {body}
      <StatusBar style="auto" />
    </QueryClientProvider>
  )
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
})
