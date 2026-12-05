/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-non-null-assertion, testing-library/await-async-queries -- react-test-renderer sync tree queries */
import { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { Image, Pressable } from 'react-native'
import { expect, test, vi } from 'vitest'
import { MoviesGrid, PosterTile } from './MoviesGrid'

const pairing = {
  baseUrl: 'http://192.168.1.5:32400',
  token: 'tok',
  certSha256: 'a'.repeat(64),
  deviceId: 'phone-1',
}

test('PosterTile is not pressable', () => {
  let placeholder: TestRenderer.ReactTestRenderer | undefined
  act(() => {
    placeholder = TestRenderer.create(
      <PosterTile title="Heat" posterUrl={null} pairing={pairing} />,
    )
  })
  expect(placeholder!.root.findAllByType(Pressable)).toHaveLength(0)

  let withPoster: TestRenderer.ReactTestRenderer | undefined
  act(() => {
    withPoster = TestRenderer.create(
      <PosterTile title="Heat" posterUrl="/images/m-heat" pairing={pairing} />,
    )
  })
  expect(withPoster!.root.findAllByType(Pressable)).toHaveLength(0)
  expect(withPoster!.root.findAllByType(Image)).toHaveLength(1)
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