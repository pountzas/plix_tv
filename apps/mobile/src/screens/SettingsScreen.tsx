import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useState } from 'react'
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
import type { PairingState, KeyValueStore } from '../pairing/pairingStore'
import { loadPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { APP_VERSION } from '../settings/appVersion'
import {
  audioLanguageLabel,
  loadPlaybackPrefs,
  type PlaybackPrefs,
} from '../settings/playbackPrefs'
import { OPEN_SOURCE_LICENSES } from '../settings/openSourceLicenses'
import { runConnectionCheck } from '../settings/settingsConnectionCheck'
import { buildPhoneSettingsContent } from '../settings/settingsContent'
import {
  UnpairServerError,
  forgetPhoneLocally,
  unpairPhone,
} from '../settings/settingsUnpair'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'

type SettingsScreenProps = {
  onNeedPair: () => void
  store?: KeyValueStore
}

export function SettingsScreen({ onNeedPair, store }: SettingsScreenProps) {
  const insets = useSafeAreaInsets()
  const kv = store ?? createSecureStoreAdapter()
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [playbackPrefs, setPlaybackPrefs] = useState<PlaybackPrefs | undefined>(
    undefined,
  )
  const [connectionLine, setConnectionLine] = useState<string | null>(null)
  const [checkBusy, setCheckBusy] = useState(false)
  const [unpairBusy, setUnpairBusy] = useState(false)
  const [unpairServerError, setUnpairServerError] = useState(false)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      const loaded = await loadPairing(kv)
      if (cancelled) {
        return
      }
      if (loaded === null) {
        onNeedPair()
        return
      }
      const prefs = await loadPlaybackPrefs(kv)
      if (cancelled) {
        return
      }
      setPairing(loaded)
      setPlaybackPrefs(prefs)
    })()
    return () => {
      cancelled = true
    }
  }, [kv, onNeedPair])

  const client =
    pairing === undefined || pairing === null
      ? null
      : createClient({
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        })

  const serverInfoQuery = useQuery({
    queryKey: ['settingsServerInfo', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.getServerInfo(),
  })

  const healthQuery = useQuery({
    queryKey: ['settingsHealth', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.probeServerHealth(),
  })

  const devicesQuery = useQuery({
    queryKey: ['settingsDevices', pairing?.baseUrl],
    enabled: client !== null,
    queryFn: () => client!.listDevices(),
  })

  const runCheck = useCallback(async () => {
    if (client === null) {
      return
    }
    setCheckBusy(true)
    try {
      const result = await runConnectionCheck(client)
      setConnectionLine(result.line)
    } finally {
      setCheckBusy(false)
    }
  }, [client])

  const handleUnpair = useCallback(async () => {
    if (client === null || pairing === null || pairing === undefined) {
      return
    }
    setUnpairBusy(true)
    setUnpairServerError(false)
    try {
      await unpairPhone(client, pairing.deviceId, kv)
      onNeedPair()
    } catch (error) {
      if (error instanceof UnpairServerError) {
        setUnpairServerError(true)
      }
    } finally {
      setUnpairBusy(false)
    }
  }, [client, kv, onNeedPair, pairing])

  const handleForgetLocally = useCallback(async () => {
    await forgetPhoneLocally(kv)
    onNeedPair()
  }, [kv, onNeedPair])

  if (
    pairing === undefined ||
    pairing === null ||
    playbackPrefs === undefined ||
    client === null
  ) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const ownDevice =
    devicesQuery.data?.find((device) => device.id === pairing.deviceId) ?? null
  const serverReachable = healthQuery.data?.online === true
  const content = buildPhoneSettingsContent({
    serverUrl: pairing.baseUrl,
    serverInfo: serverInfoQuery.data ?? null,
    ownDevice,
    appVersion: APP_VERSION,
    hasToken: true,
    serverReachable,
  })

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top, spacing.lg) },
      ]}
    >
      <Text style={styles.screenTitle}>Settings</Text>

      <Text style={styles.sectionTitle}>Server</Text>
      <View style={styles.card}>
        <Text style={styles.serverStatus}>{content.serverStatusLine}</Text>
        <Text style={styles.metaLabel}>Token</Text>
        <Text style={styles.bodyText}>{content.tokenStatus}</Text>
        <Text style={styles.metaLabel}>This phone</Text>
        <Text style={styles.bodyText}>{content.thisPhoneName}</Text>
        <Text style={styles.metaLabel}>Address</Text>
        <Text style={styles.monoText}>{content.serverAddress}</Text>
        <Pressable
          accessibilityLabel="Check connection"
          testID="settings-check-connection"
          style={({ pressed }) => [
            styles.primaryButton,
            pressed ? styles.buttonPressed : null,
            checkBusy ? styles.buttonDisabled : null,
          ]}
          disabled={checkBusy}
          onPress={() => {
            void runCheck()
          }}
        >
          <Text style={styles.primaryButtonText}>
            {checkBusy ? 'Checking…' : 'Check connection'}
          </Text>
        </Pressable>
        {connectionLine !== null ? (
          <Text style={styles.connectionLine}>{connectionLine}</Text>
        ) : null}
      </View>

      <Text style={styles.sectionTitle}>Playback</Text>
      <View style={styles.card}>
        <Text style={styles.metaLabel}>Quality</Text>
        <Text style={styles.bodyText}>{content.qualityLabel}</Text>
        <Text style={styles.hintText}>
          Server may transcode when needed; quality selection is not available yet.
        </Text>
        <Text style={styles.metaLabel}>Subtitles</Text>
        <Text style={styles.bodyText}>
          {playbackPrefs.subtitles === 'off' ? 'Off' : 'On'}
        </Text>
        <Text style={styles.metaLabel}>Audio language</Text>
        <Text style={styles.bodyText}>
          {audioLanguageLabel(playbackPrefs.audioLanguage)}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>About</Text>
      <View style={styles.card}>
        <Text style={styles.metaLabel}>Version</Text>
        <Text style={styles.bodyText}>
          {content.appVersion} · API {content.apiVersion}
        </Text>
        <Text style={styles.metaLabel}>Open-source licenses</Text>
        {OPEN_SOURCE_LICENSES.map((entry) => (
          <Text key={entry} style={styles.licenseLine}>
            {entry}
          </Text>
        ))}
      </View>

      <View style={styles.dangerCard}>
        <Text style={styles.dangerText}>
          Unpair this phone removes this device from {content.serverName} and
          deletes its saved token.
        </Text>
        <Pressable
          accessibilityLabel="Unpair this phone"
          testID="settings-unpair"
          style={({ pressed }) => [
            styles.dangerButton,
            pressed ? styles.buttonPressed : null,
            unpairBusy ? styles.buttonDisabled : null,
          ]}
          disabled={unpairBusy}
          onPress={() => {
            void handleUnpair()
          }}
        >
          <Text style={styles.dangerButtonText}>
            {unpairBusy ? 'Unpairing…' : 'Unpair this phone'}
          </Text>
        </Pressable>
        {unpairServerError ? (
          <>
            <Text style={styles.dangerText}>Could not reach the server.</Text>
            <Pressable
              accessibilityLabel="Forget locally"
              style={({ pressed }) => [
                styles.secondaryDangerButton,
                pressed ? styles.buttonPressed : null,
              ]}
              disabled={unpairBusy}
              onPress={() => {
                void handleForgetLocally()
              }}
            >
              <Text style={styles.dangerButtonText}>Forget locally</Text>
            </Pressable>
          </>
        ) : null}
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
  sectionTitle: {
    marginTop: spacing.md,
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  dangerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.danger,
    padding: spacing.lg,
    gap: spacing.md,
    marginTop: spacing.md,
  },
  serverStatus: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  metaLabel: {
    marginTop: spacing.sm,
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  bodyText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
  },
  monoText: {
    fontFamily: fonts.mono,
    fontSize: typography.size.body,
    color: colors.text,
  },
  hintText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    lineHeight: 18,
  },
  licenseLine: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  connectionLine: {
    fontFamily: fonts.mono,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  primaryButton: {
    marginTop: spacing.md,
    backgroundColor: colors.accentStrong,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  primaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  dangerButton: {
    backgroundColor: 'rgba(248, 113, 113, 0.2)',
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  secondaryDangerButton: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  dangerButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.danger,
  },
  dangerText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
    lineHeight: 22,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
})