/* eslint-disable @typescript-eslint/no-deprecated -- react-test-renderer smoke tests */
/* eslint-disable import/first -- vi.mock must load before SettingsScreen imports runtime client */
import { beforeEach, expect, test, vi } from 'vitest'

vi.mock('../updates/runtimeUpdatesClient', () => ({
  runtimeUpdatesClient: {
    currentlyRunning: () => null,
    checkForUpdate: vi.fn(async () => ({ isAvailable: false })),
    fetchUpdate: vi.fn(async () => {}),
    reload: vi.fn(async () => {}),
  },
}))

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { PAIRING_KEY } from '../pairing/pairingStore'
import { PLAYBACK_PREFERENCES_KEY } from '../player/playbackPreferences'
import type { UpdatesClient } from '../updates/updatesClient'
import { SettingsScreen } from './SettingsScreen'
import {
  SETTINGS_UPDATE_DISABLED_MESSAGE,
  SETTINGS_UPDATE_NEEDS_APK_MESSAGE,
  SETTINGS_UPDATE_READY_LABEL,
  SETTINGS_UPDATE_UP_TO_DATE_LABEL,
} from './settingsUpdateCopy'

function mountedFindAll(
  tree: TestRenderer.ReactTestRenderer,
  predicate: (node: TestRenderer.ReactTestInstance) => boolean,
): TestRenderer.ReactTestInstance[] | null {
  try {
    return tree.root.findAll(predicate)
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Can't access .root on unmounted test renderer"
    ) {
      return null
    }
    throw error
  }
}

function pressableWithLabel(
  root: TestRenderer.ReactTestInstance,
  label: string,
): TestRenderer.ReactTestInstance {
  const matches = root.findAll(
    (node) =>
      typeof node.props.onPress === 'function' &&
      node
        .findAll(
          (child) =>
            String(child.type) === 'Text' && child.props.children === label,
        )
        .length > 0,
  )
  if (matches.length === 0) {
    throw new Error(`Pressable not found: ${label}`)
  }
  return matches[0]
}

function fakeUpdatesClient(overrides: Partial<UpdatesClient> & Pick<UpdatesClient, 'currentlyRunning'>): UpdatesClient {
  return {
    checkForUpdate: vi.fn(async () => ({ isAvailable: false })),
    fetchUpdate: vi.fn(async () => {}),
    reload: vi.fn(async () => {}),
    ...overrides,
  }
}

const getItemMock = vi.fn<(_key: string) => Promise<string | null>>()

const stableAdapter = {
  getItem: (key: string) => getItemMock(key),
  setItem: vi.fn(async () => undefined),
  deleteItem: vi.fn(async () => undefined),
}

vi.mock('../pairing/secureStoreAdapter', () => ({
  createSecureStoreAdapter: () => stableAdapter,
}))

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: { children: React.ReactNode }) => children,
}))

vi.mock('svg-flags', () => ({
  Flag: () => null,
}))

vi.mock('../api/client', () => ({
  createClient: () => ({
    getServerInfo: async () => ({
      name: 'NIKOS-PC',
      version: '0.1.0',
      apiVersion: '0.1.0-slice1',
    }),
    probeServerHealth: async () => ({ online: true, latencyMs: 5 }),
    deleteDevice: async () => undefined,
    listMovies: async () => [
      { id: 'm-1', title: 'Heat', year: 1995, libraryId: 'lib-1' },
    ],
    getMovieWatchProviders: async () => ({
      region: 'GR',
      providers: [
        {
          providerId: 8,
          name: 'Netflix',
          monetization: 'flatrate',
          displayPriority: 1,
          logoUrl: null,
        },
      ],
    }),
  }),
}))

const SECRET_TOKEN = 'super-secret-bearer-token-xyz'

beforeEach(() => {
  getItemMock.mockReset()
  getItemMock.mockImplementation(async (key) => {
    if (key === PAIRING_KEY) {
      return JSON.stringify({
        baseUrl: 'https://10.0.0.8:32400',
        certSha256: 'a'.repeat(64),
        token: SECRET_TOKEN,
        deviceId: 'phone-1',
      })
    }
    if (key === PLAYBACK_PREFERENCES_KEY) {
      return JSON.stringify({ subtitleMode: 'off', audioLanguage: 'en' })
    }
    return null
  })
})

test('SettingsScreen never renders the bearer token value', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Token saved securely')) {
      expect(json).not.toContain(SECRET_TOKEN)
      return
    }
  }
  expect(JSON.stringify(tree.toJSON())).toContain('Token saved securely')
})

test('SettingsScreen shows Quality Original read-only', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Original')) {
      expect(json).toContain('Original')
      return
    }
  }
  const json = JSON.stringify(tree.toJSON())
  expect(json).toContain('Original')
})

async function renderSettingsScreen(updatesClient?: UpdatesClient) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen
        onNeedPair={() => undefined}
        store={stableAdapter}
        updatesClient={updatesClient}
      />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Token saved securely')) {
      return { tree, json }
    }
  }
  return { tree, json: JSON.stringify(tree.toJSON()) }
}

test('SettingsScreen About shows OTA metadata when updates are enabled', async () => {
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => ({
      channel: 'production',
      runtimeVersion: 'fp-runtime',
      updateId: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      isEmbeddedLaunch: true,
    }),
  })
  const { json } = await renderSettingsScreen(updatesClient)
  expect(json).toContain('fp-runtime')
  expect(json).toContain('production')
  expect(json).toContain('aaaaaaaa')
  expect(json).toContain('Embedded')
  expect(json).toContain('Check for updates')
})

test('SettingsScreen disables update check when OTA is unavailable', async () => {
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => null,
  })
  const { json } = await renderSettingsScreen(updatesClient)
  expect(json).toContain(SETTINGS_UPDATE_DISABLED_MESSAGE)
})

test('SettingsScreen check flow shows up to date', async () => {
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => ({ channel: 'production' }),
    checkForUpdate: vi.fn(async () => ({ isAvailable: false })),
  })
  const { tree } = await renderSettingsScreen(updatesClient)
  const root = tree.root
  const checkButton = pressableWithLabel(root, 'Check for updates')
  await TestRenderer.act(async () => {
    checkButton.props.onPress()
  })
  await TestRenderer.act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(JSON.stringify(tree.toJSON())).toContain(SETTINGS_UPDATE_UP_TO_DATE_LABEL)
})

test('SettingsScreen check flow offers restart and reloads when ready', async () => {
  const reload = vi.fn(async () => {})
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => ({ channel: 'production' }),
    checkForUpdate: vi.fn(async () => ({ isAvailable: true })),
    fetchUpdate: vi.fn(async () => {}),
    reload,
  })
  const { tree } = await renderSettingsScreen(updatesClient)
  const root = tree.root
  const checkButton = pressableWithLabel(root, 'Check for updates')
  await TestRenderer.act(async () => {
    checkButton.props.onPress()
  })
  await TestRenderer.act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  const afterCheck = JSON.stringify(tree.toJSON())
  expect(afterCheck).toContain(SETTINGS_UPDATE_READY_LABEL)
  const restartButton = pressableWithLabel(root, 'Restart to apply')
  await TestRenderer.act(async () => {
    restartButton.props.onPress()
  })
  expect(reload).toHaveBeenCalledOnce()
})

test('SettingsScreen check flow surfaces offline errors', async () => {
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => ({ channel: 'production' }),
    checkForUpdate: vi.fn(async () => {
      throw new Error('offline')
    }),
  })
  const { tree } = await renderSettingsScreen(updatesClient)
  const root = tree.root
  const checkButton = pressableWithLabel(root, 'Check for updates')
  await TestRenderer.act(async () => {
    checkButton.props.onPress()
  })
  await TestRenderer.act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(JSON.stringify(tree.toJSON())).toMatch(/network connection/i)
})

test('SettingsScreen check flow explains when a new APK is required', async () => {
  const updatesClient = fakeUpdatesClient({
    currentlyRunning: () => ({ channel: 'production' }),
    checkForUpdate: vi.fn(async () => ({
      isAvailable: false,
      reason: 'updateRejectedBySelectionPolicy',
    })),
  })
  const { tree } = await renderSettingsScreen(updatesClient)
  const root = tree.root
  const checkButton = pressableWithLabel(root, 'Check for updates')
  await TestRenderer.act(async () => {
    checkButton.props.onPress()
  })
  await TestRenderer.act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  expect(JSON.stringify(tree.toJSON())).toContain(SETTINGS_UPDATE_NEEDS_APK_MESSAGE)
})

test('SettingsScreen loads pairing once across three parent rerenders', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const onNeedPair = vi.fn()
  const element = (
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={onNeedPair} store={stableAdapter} />
    </QueryClientProvider>
  )
  const tree = TestRenderer.create(element)
  tree.update(element)
  tree.update(element)
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  }
  const pairingReads = getItemMock.mock.calls.filter(([key]) => key === PAIRING_KEY)
  expect(pairingReads.length).toBe(1)
})

test('SettingsScreen shows Where to watch with GR default and TMDB attribution', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const json = JSON.stringify(tree.toJSON())
    if (json.includes('Where to watch') && json.includes('Greece')) {
      expect(json).toContain('Show all services')
      expect(json).toMatch(/TMDB API/)
      return
    }
  }
  throw new Error('Where to watch section did not render')
})

test('SettingsScreen persists Show all services locally', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const switches = mountedFindAll(
      tree,
      (node) =>
        String(node.type) === 'Switch' &&
        node.props.accessibilityLabel === 'Show all services' &&
        typeof node.props.onValueChange === 'function',
    )
    if (switches !== null && switches.length > 0) {
      await TestRenderer.act(async () => {
        switches[0].props.onValueChange(true)
      })
      expect(stableAdapter.setItem).toHaveBeenCalledWith('plix.watch.showAllServices', 'true')
      return
    }
  }
  throw new Error('Show all services switch not found')
})

test('SettingsScreen persists provider subscription ticks locally', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const tree = TestRenderer.create(
    <QueryClientProvider client={client}>
      <SettingsScreen onNeedPair={() => undefined} store={stableAdapter} />
    </QueryClientProvider>,
  )
  for (let attempt = 0; attempt < 30; attempt += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
    const netflixTick = mountedFindAll(
      tree,
      (node) =>
        node.props.accessibilityRole === 'checkbox' &&
        node.props.accessibilityLabel === 'Netflix' &&
        typeof node.props.onPress === 'function',
    )
    if (netflixTick !== null && netflixTick.length > 0) {
      await TestRenderer.act(async () => {
        netflixTick[0].props.onPress()
      })
      expect(stableAdapter.setItem).toHaveBeenCalledWith(
        'plix.watch.subscribedProviderIds',
        '[8]',
      )
      return
    }
  }
  throw new Error('Netflix provider checkbox not found')
})