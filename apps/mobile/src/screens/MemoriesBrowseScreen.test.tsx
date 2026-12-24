/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-non-null-assertion, testing-library/await-async-queries, testing-library/render-result-naming-convention -- react-test-renderer sync tree queries */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { Image, Pressable, Text } from 'react-native'
import { beforeEach, expect, test, vi } from 'vitest'
import { plixClientGreekFreeTvMocks } from '../api/plixClientTestExtras'
import type { LibraryDto, MemoryItemDto, PlixClient } from '../api/types'
import { MemoriesBrowseScreen, MemoryTile } from './MemoriesBrowseScreen'

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok',
  certSha256: 'a'.repeat(64),
  deviceId: 'phone-1',
}

const photoA: MemoryItemDto = {
  id: 'mem-photo-a',
  libraryId: 'lib-trips',
  path: '/photos/a.jpg',
  mediaKind: 'photo',
  takenAt: '2026-11-28T12:00:00Z',
}

const videoA: MemoryItemDto = {
  id: 'mem-video-a',
  libraryId: 'lib-trips',
  path: '/photos/clip.mp4',
  mediaKind: 'video',
  takenAt: '2026-11-27T12:00:00Z',
  durationMs: 12_000,
}

const photoHome: MemoryItemDto = {
  id: 'mem-photo-home',
  libraryId: 'lib-home',
  path: '/home/b.jpg',
  mediaKind: 'photo',
  takenAt: '2026-10-01T12:00:00Z',
}

const memoryLibraries: LibraryDto[] = [
  { id: 'lib-trips', name: 'Trips', kind: 'memories', path: 'C:/Trips' },
  { id: 'lib-home', name: 'Home', kind: 'memories', path: 'C:/Home' },
]

let memoriesData: MemoryItemDto[] = [photoA, videoA, photoHome]

function mockClient(): PlixClient {
  return {
    completePairing: vi.fn(),
    startPairing: vi.fn(),
    listLibraries: vi.fn().mockResolvedValue(memoryLibraries),
    listMovies: vi.fn(),
    getMovie: vi.fn(),
    listMovieVersions: vi.fn().mockResolvedValue([]),
    listEpisodeVersions: vi.fn().mockResolvedValue([]),
    getMovieWatchProviders: vi.fn(),
    listShows: vi.fn(),
    getShow: vi.fn(),
    getShowWatchProviders: vi.fn(),
    listShowEpisodes: vi.fn(),
    listMemories: vi.fn().mockImplementation(async () => memoriesData),
    listTracks: vi.fn(),
    getContinueWatching: vi.fn(),
    createPlaybackSession: vi.fn(),
    listDevices: vi.fn(),
    patchDeviceParentalLimit: vi.fn(),
    deleteDevice: vi.fn(),
    getServerInfo: vi.fn().mockResolvedValue({
      name: 'NIKOS-PC',
      version: '1',
      apiVersion: '1',
    }),
    probeServerHealth: vi.fn(),
    sendPlaybackCommand: vi.fn(),
    deletePlaybackSession: vi.fn(),
    putProgress: vi.fn(),
    getProgress: vi.fn(),
    getSessionPosition: vi.fn(),
    ...plixClientGreekFreeTvMocks(),
  }
}

beforeEach(() => {
  memoriesData = [photoA, videoA, photoHome]
})

async function renderBrowseScreen(
  props: {
    onOpenPhoto?: (id: string) => void
    onPlayVideo?: (id: string, title: string) => void
  } = {},
): Promise<TestRenderer.ReactTestRenderer> {
  const client = mockClient()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  let view: TestRenderer.ReactTestRenderer | undefined
  await act(async () => {
    view = TestRenderer.create(
      <QueryClientProvider client={queryClient}>
        <MemoriesBrowseScreen
          pairing={pairing}
          client={client}
          onOpenPhoto={props.onOpenPhoto ?? (() => undefined)}
          onPlayVideo={props.onPlayVideo ?? (() => undefined)}
        />
      </QueryClientProvider>,
    )
  })
  for (let attempt = 0; attempt < 40; attempt += 1) {
    await act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 0)
      })
    })
    const json = JSON.stringify(view!.toJSON())
    if (json.includes('November 2026')) {
      return view!
    }
  }
  throw new Error('MemoriesBrowseScreen did not finish loading')
}

test('MemoryTile renders a play placeholder for video, not an Image', () => {
  let tree: TestRenderer.ReactTestRenderer | undefined
  act(() => {
    tree = TestRenderer.create(
      <MemoryTile
        item={videoA}
        pairing={pairing}
        onOpenPhoto={() => undefined}
        onPlayVideo={() => undefined}
      />,
    )
  })
  expect(tree!.root.findAllByType(Image)).toHaveLength(0)
  const labels = tree!.root.findAllByType(Text).map((node) => node.props.children)
  expect(labels).toContain('0:12')
})

test('MemoryTile uses resizeMethod resize on photo thumbnails', () => {
  let tree: TestRenderer.ReactTestRenderer | undefined
  act(() => {
    tree = TestRenderer.create(
      <MemoryTile
        item={photoA}
        pairing={pairing}
        onOpenPhoto={() => undefined}
        onPlayVideo={() => undefined}
      />,
    )
  })
  const images = tree!.root.findAllByType(Image)
  expect(images).toHaveLength(1)
  const [thumb] = images
  expect(thumb.props.resizeMethod).toBe('resize')
  expect(thumb.props.source.uri).toContain('/thumbnails/mem-photo-a?size=256')
})

test('MemoriesBrowseScreen has no add-library or scan controls', async () => {
  const tree = await renderBrowseScreen()
  const labels = tree.root
    .findAllByType(Text)
    .map((node) => String(node.props.children ?? ''))
    .join(' ')
  expect(labels.toLowerCase()).not.toMatch(/add library/)
  expect(labels.toLowerCase()).not.toMatch(/scan/)
})

test('tapping a video tile calls onPlayVideo', async () => {
  const onPlayVideo = vi.fn()
  const tree = await renderBrowseScreen({ onPlayVideo })
  const pressables = tree.root.findAllByType(Pressable)
  const videoCell = pressables.find(
    (node) => node.props.accessibilityLabel?.includes('November 27, 2026'),
  )
  expect(videoCell).toBeDefined()
  act(() => {
    videoCell!.props.onPress()
  })
  expect(onPlayVideo).toHaveBeenCalledWith('mem-video-a', expect.stringMatching(/November 27, 2026/))
})

test('tapping a photo tile calls onOpenPhoto', async () => {
  const onOpenPhoto = vi.fn()
  const tree = await renderBrowseScreen({ onOpenPhoto })
  const pressables = tree.root.findAllByType(Pressable)
  const photoCell = pressables.find(
    (node) => node.props.accessibilityLabel?.includes('November 28, 2026'),
  )
  expect(photoCell).toBeDefined()
  act(() => {
    photoCell!.props.onPress()
  })
  expect(onOpenPhoto).toHaveBeenCalledWith('mem-photo-a')
})

test('library chips filter items by library', async () => {
  const tree = await renderBrowseScreen()
  const homeChip = tree.root
    .findAllByType(Pressable)
    .find((node) => {
      const children = node.findAllByType(Text)
      return children.some((t) => t.props.children === 'Home')
    })
  expect(homeChip).toBeDefined()
  await act(async () => {
    homeChip!.props.onPress()
    await new Promise((resolve) => {
      setTimeout(resolve, 0)
    })
  })
  const json = JSON.stringify(tree.toJSON())
  expect(json).toContain('mem-photo-home')
  expect(json).not.toContain('mem-photo-a')
  expect(json).not.toContain('mem-video-a')
})