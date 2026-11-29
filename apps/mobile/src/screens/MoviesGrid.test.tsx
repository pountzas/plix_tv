import { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { Pressable, View } from 'react-native'
import { expect, test, vi } from 'vitest'
import { MoviesGrid, PosterTile } from './MoviesGrid'

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok',
  certSha256: null,
  deviceId: 'phone-1',
}

test('PosterTile is not pressable', () => {
  const tree = TestRenderer.create(
    <PosterTile title="Heat" posterUrl={null} pairing={pairing} />,
  )
  let hasPressable = true
  try {
    tree.root.findByType(Pressable)
  } catch {
    hasPressable = false
  }
  expect(hasPressable).toBe(false)
  expect(tree.root.findByType(View)).toBeDefined()
})

test('tapping a movie poster calls onOpenMovie', () => {
  const onOpenMovie = vi.fn()
  let tree: TestRenderer.ReactTestRenderer | undefined
  act(() => {
    tree = TestRenderer.create(
      <MoviesGrid
        heading="All movies · 1 · A–Z"
        movies={[
          { id: 'm-heat', title: 'Heat', year: 1995, libraryId: 'lib1' },
        ]}
        pairing={pairing}
        onOpenMovie={onOpenMovie}
        onPlayOnTv={() => undefined}
      />,
    )
  })
  const pressables = tree!.root.findAllByType(Pressable)
  const cell = pressables.find(
    (node) =>
      node.props.accessibilityRole === 'button' &&
      typeof node.props.onPress === 'function',
  )
  expect(cell).toBeDefined()
  act(() => {
    cell!.props.onPress()
  })
  expect(onOpenMovie).toHaveBeenCalledWith('m-heat', 'Heat')
})