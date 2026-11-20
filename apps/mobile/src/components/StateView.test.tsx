import * as React from 'react'
import TestRenderer from 'react-test-renderer'
import { expect, test, vi } from 'vitest'
import { StateView } from './StateView'

test('StateView renders title, body, icon, and action label', () => {
  const onPress = vi.fn()
  let renderer: TestRenderer.ReactTestRenderer
  TestRenderer.act(() => {
    renderer = TestRenderer.create(
      <StateView
        icon={<React.Fragment>icon</React.Fragment>}
        title="Offline"
        body="Check your connection"
        action={{ label: 'Retry', onPress }}
      />,
    )
  })
  const labels = renderer!.root
    .findAll((node) => typeof node.props?.children === 'string')
    .map((node) => node.props.children as string)
  expect(labels).toContain('Offline')
  expect(labels).toContain('Check your connection')
  expect(labels).toContain('Retry')
})

test('StateView action onPress is wired', () => {
  const onPress = vi.fn()
  let renderer: TestRenderer.ReactTestRenderer | undefined
  TestRenderer.act(() => {
    renderer = TestRenderer.create(
      <StateView body="Body" action={{ label: 'OK', onPress }} />,
    )
  })
  const pressable = renderer!.root.findByProps({ accessibilityRole: 'button' })
  TestRenderer.act(() => {
    pressable.props.onPress()
  })
  expect(onPress).toHaveBeenCalledOnce()
})