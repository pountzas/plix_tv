import type { MediaKindDto } from '../api/types'
import type { ServerPinFormPatch } from '../pairing/applyServerPinQr'

export type MainTab = 'library' | 'search' | 'devices' | 'settings'

export type QrScanKind = 'tv-setup' | 'server-pin'

export type AppScreen =
  | { name: 'boot' }
  | { name: 'pair'; scanPrefill?: ServerPinFormPatch }
  | { name: 'qrScan'; kind: QrScanKind }
  | { name: 'main'; tab: MainTab }
  | { name: 'showDetail'; showId: string; returnTab: MainTab }
  | { name: 'movieDetail'; movieId: string; title: string; returnTab: MainTab }
  | { name: 'memoryPhoto'; memoryId: string; returnTab: MainTab }
  | { name: 'greekFreeTvTitle'; titleId: string; returnTab: MainTab }
  | {
      name: 'player'
      mediaId: string
      progressMediaId?: string
      mediaKind: MediaKindDto
      title: string
      startPositionMs?: number
    }
  | {
      name: 'remote'
      mediaId: string
      mediaKind: MediaKindDto
      castSession?: { sessionId: string; tvName: string }
    }

export const INITIAL_APP_SCREEN: AppScreen = { name: 'boot' }

type AppScreenAction =
  | { type: 'pairingLoaded'; paired: boolean }
  | { type: 'selectTab'; tab: MainTab }
  | { type: 'goPair' }
  | { type: 'goQrScan'; kind: QrScanKind }
  | { type: 'closeQrScan' }
  | { type: 'serverPinScanned'; patch: ServerPinFormPatch }
  | { type: 'goLibrary' }
  | {
      type: 'playMedia'
      mediaId: string
      progressMediaId?: string
      mediaKind: MediaKindDto
      title: string
      startPositionMs?: number
    }
  | { type: 'playOnTv'; mediaId: string; mediaKind: MediaKindDto }
  | {
      type: 'playOnTvHandoff'
      mediaId: string
      mediaKind: MediaKindDto
      sessionId: string
      tvName: string
    }
  | { type: 'openShow'; showId: string }
  | { type: 'openMovie'; movieId: string; title: string }
  | { type: 'openMemoryPhoto'; memoryId: string }
  | { type: 'openGreekFreeTvTitle'; titleId: string }
  | { type: 'closeGreekFreeTvTitle' }
  | { type: 'closeShowDetail' }
  | { type: 'closeMovieDetail' }
  | { type: 'closeMemoryPhoto' }

export function reduceAppScreen(
  screen: AppScreen,
  action: AppScreenAction,
): AppScreen {
  switch (action.type) {
    case 'pairingLoaded':
      return action.paired ? { name: 'main', tab: 'library' } : { name: 'pair' }
    case 'selectTab':
      if (screen.name === 'main') {
        return { name: 'main', tab: action.tab }
      }
      return screen
    case 'openShow':
      if (screen.name === 'main') {
        return {
          name: 'showDetail',
          showId: action.showId,
          returnTab: screen.tab,
        }
      }
      return {
        name: 'showDetail',
        showId: action.showId,
        returnTab: 'search',
      }
    case 'openMovie':
      if (screen.name === 'main') {
        return {
          name: 'movieDetail',
          movieId: action.movieId,
          title: action.title,
          returnTab: screen.tab,
        }
      }
      return {
        name: 'movieDetail',
        movieId: action.movieId,
        title: action.title,
        returnTab: 'search',
      }
    case 'closeShowDetail':
      if (screen.name === 'showDetail') {
        return { name: 'main', tab: screen.returnTab }
      }
      return screen
    case 'closeMovieDetail':
      if (screen.name === 'movieDetail') {
        return { name: 'main', tab: screen.returnTab }
      }
      return screen
    case 'openMemoryPhoto':
      if (screen.name === 'main') {
        return {
          name: 'memoryPhoto',
          memoryId: action.memoryId,
          returnTab: screen.tab,
        }
      }
      return {
        name: 'memoryPhoto',
        memoryId: action.memoryId,
        returnTab: 'library',
      }
    case 'closeMemoryPhoto':
      if (screen.name === 'memoryPhoto') {
        return { name: 'main', tab: screen.returnTab }
      }
      return screen
    case 'openGreekFreeTvTitle':
      if (screen.name === 'main') {
        return {
          name: 'greekFreeTvTitle',
          titleId: action.titleId,
          returnTab: screen.tab,
        }
      }
      return {
        name: 'greekFreeTvTitle',
        titleId: action.titleId,
        returnTab: 'library',
      }
    case 'closeGreekFreeTvTitle':
      if (screen.name === 'greekFreeTvTitle') {
        return { name: 'main', tab: screen.returnTab }
      }
      return screen
    case 'goPair':
      return { name: 'pair' }
    case 'goQrScan':
      return { name: 'qrScan', kind: action.kind }
    case 'closeQrScan':
      if (screen.name === 'qrScan') {
        if (screen.kind === 'tv-setup') {
          return { name: 'main', tab: 'devices' }
        }
        return { name: 'pair' }
      }
      return screen
    case 'serverPinScanned':
      return { name: 'pair', scanPrefill: action.patch }
    case 'goLibrary':
      return { name: 'main', tab: 'library' }
    case 'playMedia':
      return {
        name: 'player',
        mediaId: action.mediaId,
        mediaKind: action.mediaKind,
        title: action.title,
        ...(action.progressMediaId !== undefined
          ? { progressMediaId: action.progressMediaId }
          : {}),
        ...(action.startPositionMs !== undefined
          ? { startPositionMs: action.startPositionMs }
          : {}),
      }
    case 'playOnTv':
      return {
        name: 'remote',
        mediaId: action.mediaId,
        mediaKind: action.mediaKind,
      }
    case 'playOnTvHandoff':
      return {
        name: 'remote',
        mediaId: action.mediaId,
        mediaKind: action.mediaKind,
        castSession: {
          sessionId: action.sessionId,
          tvName: action.tvName,
        },
      }
    default: {
      const _exhaustive: never = action
      throw new Error(`Unhandled navigation action: ${String(_exhaustive)}`)
    }
  }
}

export function shouldShowTabBar(screen: AppScreen): boolean {
  return screen.name === 'main'
}