import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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
import { DevicePegiLimitRow } from './DevicePegiLimitRow'
import { viewerIsAdmin } from './deviceParental'
import {
  devicesAdminFootnote,
  devicesPegiUpdateFailedMessage,
  DEVICES_SCREEN_SUBTITLE,
  pairAnotherDeviceInstructions,
} from './devicesScreenCopy'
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
  const queryClient = useQueryClient()
  const [pairing, setPairing] = useState<StoredPairing | undefined>(undefined)
  const [savingDeviceId, setSavingDeviceId] = useState<string | null>(null)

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

  const updatePegiMutation = useMutation({
    mutationFn: async (input: { deviceId: string; maxPegi: number | null }) => {
      if (client == null) {
        throw new Error('client not ready')
      }
      setSavingDeviceId(input.deviceId)
      await client.patchDeviceParentalLimit(input.deviceId, input.maxPegi)
    },
    onSettled: () => {
      setSavingDeviceId(null)
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['devices', pairing?.baseUrl] })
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
  const rawDevices = devicesQuery.data ?? []
  const viewerAdmin = viewerIsAdmin(rawDevices, pairing.deviceId)
  const deviceRows = devicesQuery.data
    ? pairedDeviceRows(devicesQuery.data, pairing.deviceId, viewerAdmin)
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
      <Text style={styles.screenSubtitle}>{DEVICES_SCREEN_SUBTITLE}</Text>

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
              <View style={styles.deviceTitleRow}>
                <Text style={styles.deviceName}>{device.name}</Text>
                <View
                  style={[
                    styles.adminBadge,
                    device.isAdmin === true ? styles.adminBadgeAdmin : styles.adminBadgeMember,
                  ]}
                >
                  <Text
                    style={[
                      styles.adminBadgeText,
                      device.isAdmin === true
                        ? styles.adminBadgeTextAdmin
                        : styles.adminBadgeTextMember,
                    ]}
                  >
                    {device.adminStatusLabel}
                  </Text>
                </View>
              </View>
              <Text style={styles.deviceMeta}>
                {device.kindLabel}
                {device.isThisDevice ? ' · this device · You' : ''}
              </Text>
              {device.pegiLimitVisible ? (
                <DevicePegiLimitRow
                  currentMaxPegi={device.maxPegi}
                  valueLabel={device.pegiLimitLabel}
                  editable={device.pegiLimitEditable}
                  saving={savingDeviceId === device.id && updatePegiMutation.isPending}
                  onSelectLimit={(maxPegi) => {
                    updatePegiMutation.reset()
                    updatePegiMutation.mutate({ deviceId: device.id, maxPegi })
                  }}
                />
              ) : null}
            </View>
          ))}
        </View>
      )}
      {updatePegiMutation.isError ? (
        <Text accessibilityRole="alert" style={styles.errorText}>
          {devicesPegiUpdateFailedMessage}
        </Text>
      ) : null}

      <Text style={styles.footnote}>{devicesAdminFootnote(viewerAdmin)}</Text>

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
  screenSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    marginTop: -spacing.sm,
    marginBottom: spacing.md,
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
  deviceTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  deviceName: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  adminBadge: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  adminBadgeAdmin: {
    backgroundColor: colors.accentBg,
  },
  adminBadgeMember: {
    backgroundColor: colors.surfaceRaised,
  },
  adminBadgeText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
  },
  adminBadgeTextAdmin: {
    color: colors.accent,
  },
  adminBadgeTextMember: {
    color: colors.textMuted,
  },
  deviceMeta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  footnote: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    lineHeight: 18,
    marginTop: spacing.sm,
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