import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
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

type TabBarProps = {
  activeTab: MainTab
  onSelectTab: (tab: MainTab) => void
}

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
        return (
          <Pressable
            key={tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => { onSelectTab(tab); }}
            style={styles.tab}
          >
            <Text
              style={[
                styles.label,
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