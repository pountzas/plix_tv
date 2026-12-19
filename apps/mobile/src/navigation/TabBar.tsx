import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path, Rect } from 'react-native-svg'
import { colors, fonts, spacing, typography } from '../theme/tokens'
import type { MainTab } from './appScreen'
import { tabBarPaddingBottom } from './tabBarInsets'

const TAB_LABELS: Record<MainTab, string> = {
  library: 'Library',
  search: 'Search',
  devices: 'Devices',
  settings: 'Settings',
}

const TABS: MainTab[] = ['library', 'search', 'devices', 'settings']

/* eslint-disable @typescript-eslint/no-deprecated -- Paper SVG icons use rect x/y viewBox coordinates */
/** Paper mobile tab bar icons (`48-0` … `4P-0`). */
const SETTINGS_GEAR_PATH =
  'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z'

type TabBarProps = {
  activeTab: MainTab
  onSelectTab: (tab: MainTab) => void
}

type TabIconProps = {
  tab: MainTab
  color: string
}

function TabIcon({ tab, color }: TabIconProps) {
  const stroke = color
  const common = {
    fill: 'none' as const,
    stroke,
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  }

  return (
    <Svg
      width={22}
      height={22}
      viewBox="0 0 24 24"
      accessible={false}
      testID={`tab-icon-${tab}`}
    >
      {tab === 'library' ? (
        <>
          <Rect {...common} x="3" y="3" width="7" height="7" rx="1" />
          <Rect {...common} x="14" y="3" width="7" height="7" rx="1" />
          <Rect {...common} x="3" y="14" width="7" height="7" rx="1" />
          <Rect {...common} x="14" y="14" width="7" height="7" rx="1" />
        </>
      ) : null}
      {tab === 'search' ? (
        <>
          <Circle {...common} cx="11" cy="11" r="7" />
          <Path {...common} d="M20 20l-3.5-3.5" />
        </>
      ) : null}
      {tab === 'devices' ? (
        <>
          <Rect {...common} x="2" y="5" width="20" height="13" rx="2" />
          <Path {...common} d="M8 21h8" />
        </>
      ) : null}
      {tab === 'settings' ? (
        <>
          <Circle {...common} cx="12" cy="12" r="3" />
          <Path {...common} d={SETTINGS_GEAR_PATH} />
        </>
      ) : null}
    </Svg>
  )
}
/* eslint-enable @typescript-eslint/no-deprecated */

export function TabBar({ activeTab, onSelectTab }: TabBarProps) {
  const insets = useSafeAreaInsets()
  const barStyle = [
    styles.bar,
    { paddingBottom: tabBarPaddingBottom(insets.bottom) },
  ]

  return (
    <View style={barStyle} accessibilityRole="tablist">
      {TABS.map((tab) => {
        const active = tab === activeTab
        const iconColor = active ? colors.accent : colors.textMuted
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityLabel={TAB_LABELS[tab]}
            accessibilityState={{ selected: active }}
            onPress={() => {
              onSelectTab(tab)
            }}
            style={styles.tab}
          >
            <TabIcon tab={tab} color={iconColor} />
            <Text
              style={[
                styles.label,
                styles.labelSpacing,
                active ? styles.labelActive : styles.labelInactive,
              ]}
            >
              {TAB_LABELS[tab]}
            </Text>
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingTop: spacing.sm,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
  },
  labelSpacing: {
    marginTop: spacing.xs,
  },
  label: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
  },
  labelActive: {
    color: colors.accent,
    fontWeight: '600',
  },
  labelInactive: {
    color: colors.textMuted,
    fontWeight: '500',
  },
})