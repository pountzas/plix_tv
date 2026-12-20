import { expect, test } from 'vitest'
import type { MediaKindDto } from '../api/types'
import {
  INITIAL_APP_SCREEN,
  type AppScreen,
  reduceAppScreen,
  shouldShowTabBar,
} from './appScreen'

const movieKind = 'movie' as MediaKindDto

test('initial screen is boot', () => {
  expect(INITIAL_APP_SCREEN).toEqual({ name: 'boot' })
})

test('goQrScan opens scanner for tv setup', () => {
  const main: AppScreen = { name: 'main', tab: 'devices' }
  expect(reduceAppScreen(main, { type: 'goQrScan', kind: 'tv-setup' })).toEqual({
    name: 'qrScan',
    kind: 'tv-setup',
  })
})

test('closeQrScan from tv setup returns to devices tab', () => {
  const scan: AppScreen = { name: 'qrScan', kind: 'tv-setup' }
  expect(reduceAppScreen(scan, { type: 'closeQrScan' })).toEqual({
    name: 'main',
    tab: 'devices',
  })
})

test('server pin scan lands on pair screen with prefill', () => {
  const scan: AppScreen = { name: 'qrScan', kind: 'server-pin' }
  expect(
    reduceAppScreen(scan, {
      type: 'serverPinScanned',
      patch: { baseUrl: 'https://192.168.1.5:32400', pin: '123456' },
    }),
  ).toEqual({
    name: 'pair',
    scanPrefill: { baseUrl: 'https://192.168.1.5:32400', pin: '123456' },
  })
})

test('pairing resolved with credentials opens library tab', () => {
  const next = reduceAppScreen(INITIAL_APP_SCREEN, { type: 'pairingLoaded', paired: true })
  expect(next).toEqual({ name: 'main', tab: 'library' })
})

test('pairing resolved without credentials opens pair screen', () => {
  const next = reduceAppScreen(INITIAL_APP_SCREEN, { type: 'pairingLoaded', paired: false })
  expect(next).toEqual({ name: 'pair' })
})

test('selectTab switches active tab on main shell', () => {
  const main: AppScreen = { name: 'main', tab: 'library' }
  expect(reduceAppScreen(main, { type: 'selectTab', tab: 'search' })).toEqual({
    name: 'main',
    tab: 'search',
  })
  expect(reduceAppScreen(main, { type: 'selectTab', tab: 'devices' })).toEqual({
    name: 'main',
    tab: 'devices',
  })
  expect(reduceAppScreen(main, { type: 'selectTab', tab: 'settings' })).toEqual({
    name: 'main',
    tab: 'settings',
  })
})

test('playMedia opens player and hides tab bar', () => {
  const main: AppScreen = { name: 'main', tab: 'library' }
  const next = reduceAppScreen(main, {
    type: 'playMedia',
    mediaId: 'm1',
    mediaKind: movieKind,
    title: 'Heat',
  })
  expect(next).toEqual({
    name: 'player',
    mediaId: 'm1',
    mediaKind: movieKind,
    title: 'Heat',
  })
  expect(shouldShowTabBar(next)).toBe(false)
})

test('playMedia keeps progress on the catalog id when playback uses a file id', () => {
  const main: AppScreen = { name: 'main', tab: 'library' }
  const next = reduceAppScreen(main, {
    type: 'playMedia',
    mediaId: 'file-1080',
    progressMediaId: 'm-heat',
    mediaKind: movieKind,
    title: 'Heat',
    startPositionMs: 1200,
  })
  expect(next).toEqual({
    name: 'player',
    mediaId: 'file-1080',
    progressMediaId: 'm-heat',
    mediaKind: movieKind,
    title: 'Heat',
    startPositionMs: 1200,
  })
})

test('playOnTvHandoff opens remote with an existing cast session', () => {
  const player: AppScreen = {
    name: 'player',
    mediaId: 'm1',
    mediaKind: movieKind,
    title: 'Heat',
  }
  const next = reduceAppScreen(player, {
    type: 'playOnTvHandoff',
    mediaId: 'm1',
    mediaKind: movieKind,
    sessionId: 'sess-handoff',
    tvName: 'Living room',
  })
  expect(next).toEqual({
    name: 'remote',
    mediaId: 'm1',
    mediaKind: movieKind,
    castSession: { sessionId: 'sess-handoff', tvName: 'Living room' },
  })
})

test('playOnTv opens remote and hides tab bar', () => {
  const main: AppScreen = { name: 'main', tab: 'library' }
  const next = reduceAppScreen(main, {
    type: 'playOnTv',
    mediaId: 'm1',
    mediaKind: movieKind,
  })
  expect(next).toEqual({ name: 'remote', mediaId: 'm1', mediaKind: movieKind })
  expect(shouldShowTabBar(next)).toBe(false)
})

test('openMemoryPhoto opens full-view photo and remembers the library tab', () => {
  const library: AppScreen = { name: 'main', tab: 'library' }
  expect(
    reduceAppScreen(library, {
      type: 'openMemoryPhoto',
      memoryId: 'mem-holiday',
    }),
  ).toEqual({
    name: 'memoryPhoto',
    memoryId: 'mem-holiday',
    returnTab: 'library',
  })
  expect(
    shouldShowTabBar(
      reduceAppScreen(library, {
        type: 'openMemoryPhoto',
        memoryId: 'mem-holiday',
      }),
    ),
  ).toBe(false)
})

test('closeMemoryPhoto returns to the tab that opened the photo', () => {
  const photo: AppScreen = {
    name: 'memoryPhoto',
    memoryId: 'mem-holiday',
    returnTab: 'library',
  }
  expect(reduceAppScreen(photo, { type: 'closeMemoryPhoto' })).toEqual({
    name: 'main',
    tab: 'library',
  })
})

test('goLibrary from player returns to library tab', () => {
  const player: AppScreen = {
    name: 'player',
    mediaId: 'm1',
    mediaKind: movieKind,
    title: 'Heat',
  }
  expect(reduceAppScreen(player, { type: 'goLibrary' })).toEqual({
    name: 'main',
    tab: 'library',
  })
  expect(shouldShowTabBar(reduceAppScreen(player, { type: 'goLibrary' }))).toBe(true)
})

test('openShow opens show detail and remembers the return tab', () => {
  const search: AppScreen = { name: 'main', tab: 'search' }
  expect(reduceAppScreen(search, { type: 'openShow', showId: 'show-bear' })).toEqual({
    name: 'showDetail',
    showId: 'show-bear',
    returnTab: 'search',
  })
  const library: AppScreen = { name: 'main', tab: 'library' }
  expect(reduceAppScreen(library, { type: 'openShow', showId: 'show-bear' })).toEqual({
    name: 'showDetail',
    showId: 'show-bear',
    returnTab: 'library',
  })
})

test('closeShowDetail returns to the tab that opened the show', () => {
  const detail: AppScreen = {
    name: 'showDetail',
    showId: 'show-bear',
    returnTab: 'search',
  }
  expect(reduceAppScreen(detail, { type: 'closeShowDetail' })).toEqual({
    name: 'main',
    tab: 'search',
  })
})

test('openMovie opens movie detail and remembers the return tab', () => {
  const library: AppScreen = { name: 'main', tab: 'library' }
  expect(
    reduceAppScreen(library, {
      type: 'openMovie',
      movieId: 'm-heat',
      title: 'Heat',
    }),
  ).toEqual({
    name: 'movieDetail',
    movieId: 'm-heat',
    title: 'Heat',
    returnTab: 'library',
  })
})

test('closeMovieDetail returns to the tab that opened the movie', () => {
  const detail: AppScreen = {
    name: 'movieDetail',
    movieId: 'm-heat',
    title: 'Heat',
    returnTab: 'library',
  }
  expect(reduceAppScreen(detail, { type: 'closeMovieDetail' })).toEqual({
    name: 'main',
    tab: 'library',
  })
})

test('playMedia passes resume position to the player screen', () => {
  const detail: AppScreen = {
    name: 'showDetail',
    showId: 'show-bear',
    returnTab: 'library',
  }
  const next = reduceAppScreen(detail, {
    type: 'playMedia',
    mediaId: 'ep-s2e4',
    mediaKind: 'episode',
    title: 'S2 E4 Honeydew',
    startPositionMs: 120_000,
  })
  expect(next).toEqual({
    name: 'player',
    mediaId: 'ep-s2e4',
    mediaKind: 'episode',
    title: 'S2 E4 Honeydew',
    startPositionMs: 120_000,
  })
})

test('shouldShowTabBar is true only on main shell', () => {
  expect(shouldShowTabBar({ name: 'boot' })).toBe(false)
  expect(shouldShowTabBar({ name: 'pair' })).toBe(false)
  expect(shouldShowTabBar({ name: 'main', tab: 'search' })).toBe(true)
  expect(
    shouldShowTabBar({
      name: 'player',
      mediaId: 'x',
      mediaKind: movieKind,
      title: 'Example',
    }),
  ).toBe(false)
})