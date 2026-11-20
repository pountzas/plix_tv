import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { createClient } from '../api/client'
import type { PairingState, KeyValueStore } from '../pairing/pairingStore'
import { loadPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { pairAnotherDeviceInstructions } from './devicesScreenCopy'
import {
  healthBadgeLabel,
  healthBadgeStyle,
  healthCheckLineForUi,
} from './devicesScreenHealth'
import { pairedDeviceRows } from './devicesView'

type DevicesScreenProps = {
  onNeedPair: () => void
  store?: KeyValueStore
}

export function DevicesScreen({ onNeedPair, store }: DevicesScreenProps) {
  const insets = useSafeAreaInsets()
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      cancelled = true
    }
  }, [onNeedPair, store])

  const client =
    pairing === undefined || pairing === null
      ? null
      : createClient({
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        })

  const serverInfoQuery = useQuery({
    queryKey: ['serverInfo', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.getServerInfo(),
  })

  const healthQuery = useQuery({
    queryKey: ['health', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.probeServerHealth(),
    refetchInterval: 30_000,
  })

  const devicesQuery = useQuery({
    queryKey: ['devices', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.listDevices(),
  })

  if (pairing === undefined || pairing === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const serverName = serverInfoQuery.data?.name ?? 'Plix server'
  const healthStyle = healthBadgeStyle(healthQuery.data)
  const healthLine = healthCheckLineForUi(healthQuery.data)
  const deviceRows = devicesQuery.data
    ? pairedDeviceRows(devicesQuery.data, pairing.deviceId)
    : []

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, spacing.lg) },
      ]}
    >
      <Text style={styles.screenTitle}>Devices</Text>

      <View style={styles.card}>
        <View style={styles.serverHeader}>
          <View style={styles.serverTitleBlock}>
            <Text style={styles.serverName}>{serverName}</Text>
            <Text style={styles.serverSubtitle}>
              Plix TV desktop · media server
            </Text>
          </View>
          <View
            style={[
              styles.badge,
              healthStyle === 'online'
                ? styles.badgeOnline
                : healthStyle === 'offline'
                  ? styles.badgeOffline
                  : styles.badgeChecking,
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                healthStyle === 'online'
                  ? styles.badgeTextOnline
                  : healthStyle === 'offline'
                    ? styles.badgeTextOffline
                    : styles.badgeTextChecking,
              ]}
            >
              {healthBadgeLabel(healthQuery.data)}
            </Text>
          </View>
        </View>

        <Text style={styles.metaLabel}>Address</Text>
        <Text style={styles.address}>{pairing.baseUrl}</Text>

        <Text style={styles.metaLabel}>Health check</Text>
        <Text style={styles.healthMono}>{healthLine}</Text>
      </View>

      <Text style={styles.sectionTitle}>Paired devices</Text>
      {devicesQuery.isPending ? (
        <ActivityIndicator color={colors.accent} style={styles.inlineSpinner} />
      ) : devicesQuery.isError ? (
        <Text style={styles.errorText}>Could not load paired devices.</Text>
      ) : (
        <View style={styles.deviceList}>
          {deviceRows.map((device) => (
            <View key={device.id} style={styles.deviceRow}>
              <Text style={styles.deviceName}>{device.name}</Text>
              <Text style={styles.deviceMeta}>
                {device.kindLabel}
                {device.isThisDevice ? ' · this device · You' : ''}
              </Text>
            </View>
          ))}
        </View>
      )}

      <Text style={styles.sectionTitle}>Pair another device</Text>
      <View style={styles.card}>
        <Text style={styles.instructions}>{pairAnotherDeviceInstructions}</Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  content: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  screenTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.display,
    fontWeight: '700',
    color: colors.text,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  serverHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  serverTitleBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  serverName: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  serverSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  badgeOnline: {
    backgroundColor: 'rgba(74, 222, 128, 0.15)',
  },
  badgeOffline: {
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
  },
  badgeChecking: {
    backgroundColor: colors.surfaceRaised,
  },
  badgeText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
  },
  badgeTextOnline: {
    color: colors.success,
  },
  badgeTextOffline: {
    color: colors.danger,
  },
  badgeTextChecking: {
    color: colors.textMuted,
  },
  metaLabel: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  address: {
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
    color: colors.text,
  },
  healthMono: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  sectionTitle: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  deviceList: {
    gap: spacing.sm,
  },
  deviceRow: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  deviceName: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  deviceMeta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  instructions: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    lineHeight: 22,
  },
  inlineSpinner: {
    marginVertical: spacing.md,
  },
  errorText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
  },
})