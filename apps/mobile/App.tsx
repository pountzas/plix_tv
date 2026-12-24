import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StatusBar } from 'expo-status-bar'
import { useCallback, useEffect, useReducer } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import type { MediaKindDto } from './src/api/types'
import { browseLan } from './src/discovery/browseLan'
import {
  INITIAL_APP_SCREEN,
  type AppScreen,
  type MainTab,
  reduceAppScreen,
} from './src/navigation/appScreen'
import { TabBar } from './src/navigation/TabBar'
import { loadPairing } from './src/pairing/pairingStore'
import { createSecureStoreAdapter } from './src/pairing/secureStoreAdapter'
import { LibraryScreen } from './src/screens/LibraryScreen'
import { NowPlayingScreen } from './src/screens/NowPlayingScreen'
import { PairScreen } from './src/screens/PairScreen'
import { PlayerScreen } from './src/screens/PlayerScreen'
import { DevicesScreen } from './src/screens/DevicesScreen'
import { SearchScreen } from './src/screens/SearchScreen'
import { SettingsScreen } from './src/screens/SettingsScreen'
import { MovieDetailScreen } from './src/screens/MovieDetailScreen'
import { MemoryPhotoScreen } from './src/screens/MemoryPhotoScreen'
import { ShowDetailScreen } from './src/screens/ShowDetailScreen'
import { GreekFreeTvTitleScreen } from './src/screens/GreekFreeTvTitleScreen'
import { QrScanRoute } from './src/screens/QrScanRoute'
import { colors } from './src/theme/tokens'
import { usePlixFonts } from './src/theme/usePlixFonts'

const queryClient = new QueryClient()

function appScreenReducer(
  screen: AppScreen,
  action: Parameters<typeof reduceAppScreen>[1],
): AppScreen {
  return reduceAppScreen(screen, action)
}

export default function App() {
  const { fontsReady, fontError } = usePlixFonts()
  const [screen, dispatch] = useReducer(appScreenReducer, INITIAL_APP_SCREEN)

  useEffect(() => {
    const ac = new AbortController()
    void (async () => {
      const pairing = await loadPairing(createSecureStoreAdapter())
      if (ac.signal.aborted) {
        return
      }
      dispatch({
        type: 'pairingLoaded',
        paired: pairing !== null,
      })
    })()
    return () => {
      ac.abort()
    }
  }, [])

  const goPair = useCallback(() => {
    dispatch({ type: 'goPair' })
  }, [])
  const goLibrary = useCallback(() => {
    dispatch({ type: 'goLibrary' })
  }, [])
  const playMedia = useCallback(
    (
      mediaId: string,
      mediaKind: MediaKindDto,
      title: string,
      startPositionMs?: number,
      progressMediaId?: string,
    ) => {
      dispatch({
        type: 'playMedia',
        mediaId,
        mediaKind,
        title,
        startPositionMs,
        progressMediaId,
      })
    },
    [],
  )
  const closeShowDetail = useCallback(() => {
    dispatch({ type: 'closeShowDetail' })
  }, [])
  const closeMovieDetail = useCallback(() => {
    dispatch({ type: 'closeMovieDetail' })
  }, [])
  const openShow = useCallback((showId: string) => {
    dispatch({ type: 'openShow', showId })
  }, [])
  const openMovie = useCallback((movieId: string, title: string) => {
    dispatch({ type: 'openMovie', movieId, title })
  }, [])
  const openMemoryPhoto = useCallback((memoryId: string) => {
    dispatch({ type: 'openMemoryPhoto', memoryId })
  }, [])
  const closeMemoryPhoto = useCallback(() => {
    dispatch({ type: 'closeMemoryPhoto' })
  }, [])
  const openGreekFreeTvTitle = useCallback((titleId: string) => {
    dispatch({ type: 'openGreekFreeTvTitle', titleId })
  }, [])
  const closeGreekFreeTvTitle = useCallback(() => {
    dispatch({ type: 'closeGreekFreeTvTitle' })
  }, [])
  const playMemoryVideo = useCallback(
    (memoryId: string, title: string) => {
      playMedia(memoryId, 'movie', title)
    },
    [playMedia],
  )
  const playOnTv = useCallback((mediaId: string, mediaKind: MediaKindDto) => {
    dispatch({ type: 'playOnTv', mediaId, mediaKind })
  }, [])
  const playOnTvHandoff = useCallback(
    (
      mediaId: string,
      mediaKind: MediaKindDto,
      handoff: { sessionId: string; tvName: string },
    ) => {
      dispatch({
        type: 'playOnTvHandoff',
        mediaId,
        mediaKind,
        sessionId: handoff.sessionId,
        tvName: handoff.tvName,
      })
    },
    [],
  )
  const selectTab = useCallback((tab: MainTab) => {
    dispatch({ type: 'selectTab', tab })
  }, [])
  const goSetupTvScan = useCallback(() => {
    dispatch({ type: 'goQrScan', kind: 'tv-setup' })
  }, [])
  const goServerPinScan = useCallback(() => {
    dispatch({ type: 'goQrScan', kind: 'server-pin' })
  }, [])
  const closeQrScan = useCallback(() => {
    dispatch({ type: 'closeQrScan' })
  }, [])
  const onServerPinScanned = useCallback(
    (patch: { baseUrl: string; pin: string }) => {
      dispatch({ type: 'serverPinScanned', patch })
    },
    [],
  )

  if (!fontsReady && fontError === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  let body
  switch (screen.name) {
    case 'boot':
      body = (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.accent} />
        </View>
      )
      break
    case 'pair':
      body = (
        <PairScreen
          key={
            screen.scanPrefill
              ? `pair:${screen.scanPrefill.baseUrl}:${screen.scanPrefill.pin}`
              : 'pair'
          }
          onPaired={goLibrary}
          onScanServerPin={goServerPinScan}
          scanPrefill={screen.scanPrefill}
          browse={browseLan}
        />
      )
      break
    case 'qrScan':
      body = (
        <QrScanRoute
          kind={screen.kind}
          onCancel={closeQrScan}
          onTvSetupComplete={closeQrScan}
          onServerPinScanned={onServerPinScanned}
          onNeedPair={goPair}
        />
      )
      break
    case 'main':
      body = (
        <View style={styles.mainShell}>
          <View style={styles.mainContent}>
            {screen.tab === 'library' ? (
              <LibraryScreen
                onNeedPair={goPair}
                onPlay={playMedia}
                onPlayOnTv={playOnTv}
                onOpenMovie={openMovie}
                onOpenShow={openShow}
                onOpenMemoryPhoto={openMemoryPhoto}
                onPlayMemoryVideo={playMemoryVideo}
                onOpenGreekFreeTvTitle={openGreekFreeTvTitle}
              />
            ) : screen.tab === 'search' ? (
              <SearchScreen
                onNeedPair={goPair}
                onOpenMovie={openMovie}
                onOpenShow={openShow}
              />
            ) : screen.tab === 'devices' ? (
              <DevicesScreen onNeedPair={goPair} onSetupTv={goSetupTvScan} />
            ) : (
              <SettingsScreen onNeedPair={goPair} />
            )}
          </View>
          <TabBar activeTab={screen.tab} onSelectTab={selectTab} />
        </View>
      )
      break
    case 'showDetail':
      body = (
        <ShowDetailScreen
          showId={screen.showId}
          onBack={closeShowDetail}
          onNeedPair={goPair}
          onPlay={playMedia}
          onPlayOnTv={playOnTv}
        />
      )
      break
    case 'movieDetail':
      body = (
        <MovieDetailScreen
          movieId={screen.movieId}
          title={screen.title}
          onBack={closeMovieDetail}
          onNeedPair={goPair}
          onPlay={playMedia}
          onPlayOnTv={playOnTv}
        />
      )
      break
    case 'memoryPhoto':
      body = (
        <MemoryPhotoScreen
          memoryId={screen.memoryId}
          onBack={closeMemoryPhoto}
          onNeedPair={goPair}
        />
      )
      break
    case 'greekFreeTvTitle':
      body = (
        <GreekFreeTvTitleScreen
          titleId={screen.titleId}
          onBack={closeGreekFreeTvTitle}
        />
      )
      break
    case 'player':
      body = (
        <PlayerScreen
          mediaId={screen.mediaId}
          progressMediaId={screen.progressMediaId}
          mediaKind={screen.mediaKind}
          title={screen.title}
          startPositionMs={screen.startPositionMs}
          onBack={goLibrary}
          onNeedPair={goPair}
          onPlayOnTvHandoff={playOnTvHandoff}
        />
      )
      break
    case 'remote':
      body = (
        <NowPlayingScreen
          mediaId={screen.mediaId}
          mediaKind={screen.mediaKind}
          initialCastSession={screen.castSession}
          onBack={goLibrary}
          onNeedPair={goPair}
        />
      )
      break
    default: {
      const _exhaustive: never = screen
      throw new Error(`Unhandled screen: ${String(_exhaustive)}`)
    }
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <View style={styles.appRoot}>{body}</View>
        <StatusBar style="light" />
      </QueryClientProvider>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  appRoot: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  mainShell: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  mainContent: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
})