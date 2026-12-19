import { describe, expect, test } from 'vitest'
import type { FocusRect } from '../../focus/spatial'
import {
  SETTINGS_FOCUS_FORGET,
  SETTINGS_FOCUS_UNPAIR,
  focusIdForCategory,
  resolveSettingsFocusedId,
  settingsActionFocusIds,
} from './settingsFocus'

const categoryNodes: FocusRect[] = ['server', 'playback', 'devices', 'about'].map(
  (item, index) => ({
    id: focusIdForCategory(item as 'server'),
    x: 0,
    y: index * 72,
    width: 220,
    height: 64,
  }),
)

describe('resolveSettingsFocusedId', () => {
  test('keeps focus when the id is still in the graph', () => {
    const nodes = [...categoryNodes]
    expect(resolveSettingsFocusedId(nodes, focusIdForCategory('playback'), 'server')).toBe(
      focusIdForCategory('playback'),
    )
  })

  test('falls back to the active category when the focused action node disappears', () => {
    const withForget = [
      ...categoryNodes,
      { id: SETTINGS_FOCUS_UNPAIR, x: 280, y: 320, width: 280, height: 72 },
      { id: SETTINGS_FOCUS_FORGET, x: 280, y: 408, width: 280, height: 72 },
    ]
    const withoutForget = [
      ...categoryNodes,
      { id: SETTINGS_FOCUS_UNPAIR, x: 280, y: 320, width: 280, height: 72 },
    ]
    expect(resolveSettingsFocusedId(withForget, SETTINGS_FOCUS_FORGET, 'server')).toBe(
      SETTINGS_FOCUS_FORGET,
    )
    expect(
      resolveSettingsFocusedId(withoutForget, SETTINGS_FOCUS_FORGET, 'server'),
    ).toBe(focusIdForCategory('server'))
  })

  test('action focus ids drop forget when server error clears', () => {
    expect(
      settingsActionFocusIds({ category: 'server', unpairServerError: true }),
    ).toEqual([SETTINGS_FOCUS_UNPAIR, SETTINGS_FOCUS_FORGET])
    expect(
      settingsActionFocusIds({ category: 'server', unpairServerError: false }),
    ).toEqual([SETTINGS_FOCUS_UNPAIR])
  })
})