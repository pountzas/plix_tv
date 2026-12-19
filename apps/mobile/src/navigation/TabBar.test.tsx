/* eslint-disable @typescript-eslint/no-deprecated, @typescript-eslint/no-non-null-assertion, testing-library/await-async-queries, testing-library/prefer-screen-queries -- react-test-renderer sync tree queries */
import { act } from 'react'
import TestRenderer from 'react-test-renderer'
import { describe, expect, it, vi } from 'vitest'
import { TabBar } from './TabBar'

vi.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ bottom: 0, top: 0, left: 0, right: 0 }),
}))

function findByTestId(
  root: TestRenderer.ReactTestInstance,
  testId: string,
): TestRenderer.ReactTestInstance {
  const matches = root.findAll(
    (node) => node.props['data-testid'] === testId,
    { deep: true },
  )
  if (matches.length === 0) {
    throw new Error(`Missing test id ${testId}`)
  }
  return matches[0]
}

describe('TabBar', () => {
  it('settings tab keeps accessible name Settings and shows the Paper gear icon', () => {
    let tree: TestRenderer.ReactTestRenderer | undefined
    act(() => {
      tree = TestRenderer.create(
        <TabBar activeTab="library" onSelectTab={() => undefined} />,
      )
    })
    const root = tree!.root
    const settingsTabs = root.findAll(
      (node) => node.props.accessibilityLabel === 'Settings',
      { deep: true },
    )
    expect(settingsTabs.length).toBeGreaterThan(0)

    const gearPaths = root.findAll(
      (node) =>
        typeof node.props.d === 'string' && node.props.d.includes('M19.4 15'),
      { deep: true },
    )
    expect(gearPaths.length).toBeGreaterThan(0)
  })

  it('library tab shows the Paper grid icon', () => {
    let tree: TestRenderer.ReactTestRenderer | undefined
    act(() => {
      tree = TestRenderer.create(
        <TabBar activeTab="settings" onSelectTab={() => undefined} />,
      )
    })
    findByTestId(tree!.root, 'tab-icon-library')
  })
})