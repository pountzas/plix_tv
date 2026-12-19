import type { CSSProperties } from 'react'
import { focusedBoxShadow, plixColors, plixFocus, plixSpacing } from '../../theme/tokens'
import { focusIdForTab } from './homeFocus'
import { HOME_TAB_HEIGHT, HOME_TAB_MIN_WIDTH } from './homeLayout'
import { HOME_TABS, homeTabLabel, type HomeTab } from './homeTab'

export type HomeTopTabsProps = {
  selectedTab: HomeTab
  focusedId: string
  onSelectTab: (tab: HomeTab) => void
}

const tabBase: CSSProperties = {
  display: 'inline-block',
  minWidth: HOME_TAB_MIN_WIDTH,
  height: HOME_TAB_HEIGHT,
  marginRight: plixSpacing.md,
  marginBottom: plixSpacing.md,
  padding: '10px 20px',
  borderRadius: plixFocus.cornerRadiusPx,
  border: '2px solid transparent',
  backgroundColor: plixColors.surfaceRaised,
  color: plixColors.textPrimary,
  fontSize: 16,
  fontWeight: 600,
  cursor: 'default',
}

function tabStyle(tab: HomeTab, selected: HomeTab, focused: boolean): CSSProperties {
  const active = tab === selected
  const isFocused = focused
  return {
    ...tabBase,
    backgroundColor: active ? plixColors.accentStrong : plixColors.surfaceRaised,
    color: active ? plixColors.textPrimary : plixColors.textSecondary,
    borderColor: isFocused ? plixFocus.ringColor : 'transparent',
    boxShadow: isFocused ? focusedBoxShadow() : 'none',
    transform: isFocused ? `scale(${plixFocus.scale})` : 'scale(1)',
  }
}

export function HomeTopTabs({ selectedTab, focusedId, onSelectTab }: HomeTopTabsProps) {
  return (
    <div data-testid="home-top-tabs">
      {HOME_TABS.map((tab) => {
        const id = focusIdForTab(tab)
        const label = homeTabLabel(tab)
        return (
          <button
            key={tab}
            type="button"
            data-focus-id={id}
            style={tabStyle(tab, selectedTab, focusedId === id)}
            tabIndex={focusedId === id ? 0 : -1}
            onClick={() => {
              onSelectTab(tab)
            }}
          >
            {label}
          </button>
        )
      })}
    </div>
  )
}