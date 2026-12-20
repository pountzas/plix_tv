import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { createClient } from '../api/client'
import type { KeyValueStore, StoredPairing } from '../pairing/pairingStore'
import { loadPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { serverConnectionStyles as shared } from './serverConnectionStyles'
import { pairAnotherDeviceInstructions } from './devicesScreenCopy'
import { healthCheckLineForUi } from './devicesScreenHealth'
import { ServerHealthBadge } from './ServerHealthBadge'
import { pairedDeviceRows } from './devicesView'

type DevicesScreenProps = {
  onNeedPair: () => void
  onSetupTv?: () => void
  store?: KeyValueStore
}

export function DevicesScreen({ onNeedPair, onSetupTv, store }: DevicesScreenProps) {
  const insets = useSafeAreaInsets()
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)

  const pairingLoadAliveRef = useRef(true)
  useEffect(() => {
    pairingLoadAliveRef.current = true
    void (async () => {
      const loaded = await loadPairing(store ?? createSecureStoreAdapter())
      if (!pairingLoadAliveRef.current) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      setPairing(loaded)
    })()
    return () => {
      pairingLoadAliveRef.current = false
    }
  }, [onNeedPair, store])

  const client =
    pairing === undefined
      ? null
      : createClient({
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        })

  const serverInfoQuery = useQuery({
    queryKey: ['serverInfo', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => {
      if (client == null) {
        throw new Error('client not ready')
      }
      return client.getServerInfo()
    },
  })

  const healthQuery = useQuery({
    queryKey: ['health', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => {
      if (client == null) {
        throw new Error('client not ready')
      }
      return client.probeServerHealth()
    },
    refetchInterval: 30_000,
  })

  const devicesQuery = useQuery({
    queryKey: ['devices', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => {
      if (client == null) {
        throw new Error('client not ready')
      }
      return client.listDevices()
    },
  })

  if (pairing === undefined) {
    return (
      <View style={shared.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const serverName = serverInfoQuery.data?.name ?? 'Plix server'
  const healthLine = healthCheckLineForUi(healthQuery.data)
  const deviceRows = devicesQuery.data
    ? pairedDeviceRows(devicesQuery.data, pairing.deviceId)
    : []

  return (
    <ScrollView
      style={shared.screenShell}
      contentContainerStyle={[
        shared.screenContent,
        { paddingTop: Math.max(insets.top, spacing.lg) },
      ]}
    >
      <Text style={shared.screenTitle}>Devices</Text>

      <View style={shared.card}>
        <View style={styles.serverHeader}>
          <View style={styles.serverTitleBlock}>
            <Text style={styles.serverName}>{serverName}</Text>
            <Text style={styles.serverSubtitle}>
              Plix TV desktop · media server
            </Text>
          </View>
          <ServerHealthBadge health={healthQuery.data} />
        </View>

        <Text style={shared.metaLabel}>Address</Text>
        <Text style={shared.address}>{pairing.baseUrl}</Text>

        <Text style={shared.metaLabel}>Health check</Text>
        <Text style={shared.healthMono}>{healthLine}</Text>
      </View>

      <Text style={shared.sectionTitle}>Paired devices</Text>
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

      <Text style={shared.sectionTitle}>Pair another device</Text>
      <View style={shared.card}>
        <Text style={styles.instructions}>{pairAnotherDeviceInstructions}</Text>
        {onSetupTv ? (
          <Pressable
            accessibilityRole="button"
            style={styles.setupTvButton}
            onPress={onSetupTv}
          >
            <Text style={styles.setupTvButtonLabel}>Set up a TV</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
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
  setupTvButton: {
    marginTop: spacing.lg,
    backgroundColor: colors.accentStrong,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  setupTvButtonLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
})