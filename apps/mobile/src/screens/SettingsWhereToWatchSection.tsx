import { Flag } from 'svg-flags'
import { useMemo, useState } from 'react'
import {
  Modal,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { PlixClient } from '../api/types'
import type { KeyValueStore } from '../pairing/pairingStore'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { serverConnectionStyles as shared } from './serverConnectionStyles'
import { filterWatchRegions, watchRegionDisplayName } from './settingsWatchRegions'
import { useSettingsWatchSection } from './useSettingsWatchSection'

type SettingsWhereToWatchSectionProps = {
  client: PlixClient
  store: KeyValueStore
}

export function SettingsWhereToWatchSection({
  client,
  store,
}: SettingsWhereToWatchSectionProps) {
  const insets = useSafeAreaInsets()
  const section = useSettingsWatchSection({ client, store })
  const [regionPickerOpen, setRegionPickerOpen] = useState(false)
  const [regionQuery, setRegionQuery] = useState('')

  const filteredRegions = useMemo(
    () => filterWatchRegions(regionQuery),
    [regionQuery],
  )

  if (!section.ready || section.prefs === null) {
    return null
  }

  const regionName = watchRegionDisplayName(section.prefs.region) ?? section.prefs.region
  const ticked = new Set(section.prefs.subscribedProviderIds)

  return (
    <>
      <Text style={shared.sectionTitle}>Where to watch</Text>
      <View style={shared.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Watch region"
          onPress={() => {
            setRegionQuery('')
            setRegionPickerOpen(true)
          }}
        >
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Region</Text>
            <View style={styles.regionValue}>
              <Text style={styles.rowValue}>{section.prefs.region}</Text>
              <Flag country={section.prefs.region.toLowerCase()} width={20} height={14} />
              <Text style={styles.rowValue}>{regionName}</Text>
            </View>
          </View>
        </Pressable>

        <Text style={shared.metaLabel}>Services I subscribe to</Text>
        {section.providerOptions.map((provider) => {
          const checked = ticked.has(provider.providerId)
          return (
            <Pressable
              key={provider.providerId}
              accessibilityRole="checkbox"
              accessibilityState={{ checked }}
              accessibilityLabel={provider.name}
              onPress={() => void section.toggleProvider(provider.providerId)}
            >
              <View style={styles.checkboxRow}>
                <View style={[styles.checkbox, checked ? styles.checkboxOn : undefined]}>
                  {checked ? <Text style={styles.checkboxMark}>✓</Text> : null}
                </View>
                <Text style={styles.checkboxLabel}>{provider.name}</Text>
              </View>
            </Pressable>
          )
        })}

        <View style={styles.switchRow}>
          <Text style={styles.rowLabel}>Show all services</Text>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel="Show all services"
            value={section.prefs.showAllServices}
            onValueChange={(value) => void section.setShowAllServices(value)}
            trackColor={{ false: colors.border, true: colors.accent }}
            thumbColor={colors.text}
          />
        </View>

        <Text style={styles.attribution}>{section.tmdbAttribution}</Text>
      </View>

      <Modal
        visible={regionPickerOpen}
        animationType="slide"
        onRequestClose={() => {
          setRegionPickerOpen(false)
        }}
      >
        <View style={[styles.modalRoot, { paddingTop: Math.max(insets.top, spacing.lg) }]}>
          <Text style={shared.screenTitle}>Watch region</Text>
          <TextInput
            accessibilityLabel="Search regions"
            placeholder="Search by code or name"
            placeholderTextColor={colors.textSubtle}
            style={styles.searchInput}
            value={regionQuery}
            onChangeText={setRegionQuery}
            autoCapitalize="none"
            autoCorrect={false}
          />
          {filteredRegions.map((entry) => (
            <Pressable
              key={entry.code}
              accessibilityRole="button"
              onPress={() => {
                void section.setRegion(entry.code)
                setRegionPickerOpen(false)
              }}
            >
              <View style={styles.regionPickerRow}>
                <Text style={styles.regionPickerCode}>{entry.code}</Text>
                <Flag country={entry.code.toLowerCase()} width={24} height={16} />
                <Text style={styles.regionPickerName}>{entry.name}</Text>
              </View>
            </Pressable>
          ))}
          {filteredRegions.length === 0 ? (
            <Text style={styles.emptySearch}>No regions match your search.</Text>
          ) : null}
          <Pressable
            style={styles.closeButton}
            onPress={() => {
              setRegionPickerOpen(false)
            }}
          >
            <Text style={styles.closeButtonText}>Close</Text>
          </Pressable>
        </View>
      </Modal>
    </>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    flexShrink: 0,
  },
  rowValue: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  regionValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  checkboxOn: {
    borderColor: colors.accent,
    backgroundColor: 'rgba(88, 166, 255, 0.15)',
  },
  checkboxMark: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '700',
    color: colors.accent,
  },
  checkboxLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.sm,
  },
  attribution: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    lineHeight: 16,
    marginTop: spacing.xs,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.sm,
  },
  searchInput: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  regionPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  regionPickerCode: {
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    width: 28,
  },
  regionPickerName: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    flex: 1,
  },
  emptySearch: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    paddingVertical: spacing.md,
  },
  closeButton: {
    marginTop: spacing.lg,
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  closeButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
})