import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { KeyValueStore } from '../pairing/pairingStore'
import type { UpdatesClient } from '../updates/updatesClient'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { ServerHealthBadge } from './ServerHealthBadge'
import { SettingsUnpairSection } from './SettingsUnpairSection'
import { OPEN_SOURCE_LICENSES } from './openSourceLicenses'
import { getMobileAppVersion } from './settingsAppVersion'
import {
  audioLanguageLabel,
  formatAboutVersion,
  QUALITY_READ_ONLY_LABEL,
  serverHeadline,
  subtitleModeLabel,
} from './settingsCopy'
import { serverConnectionStyles as shared } from './serverConnectionStyles'
import { SettingsWhereToWatchSection } from './SettingsWhereToWatchSection'
import { useSettingsScreenState } from './useSettingsScreenState'

type SettingsScreenProps = {
  onNeedPair: () => void
  store?: KeyValueStore
  updatesClient?: UpdatesClient
}

export function SettingsScreen({ onNeedPair, store, updatesClient }: SettingsScreenProps) {
  const insets = useSafeAreaInsets()
  const state = useSettingsScreenState({ onNeedPair, store, updatesClient })

  if (!state.ready || state.prefs === null || state.pairing === null) {
    return (
      <View style={shared.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const serverName = state.serverInfo?.name ?? 'Plix server'
  const headline = serverHeadline(serverName, state.serverConnected)
  const apiVersion = state.serverInfo?.apiVersion ?? '…'

  return (
    <ScrollView
      style={shared.screenShell}
      contentContainerStyle={[
        shared.screenContent,
        { paddingTop: Math.max(insets.top, spacing.lg) },
      ]}
    >
      <Text style={shared.screenTitle}>Settings</Text>

      <Text style={shared.sectionTitle}>Server</Text>
      <View style={shared.card}>
        <View style={styles.serverHeader}>
          <Text style={styles.headline}>{headline}</Text>
          <ServerHealthBadge health={state.healthSnapshot} />
        </View>

        <Text style={shared.metaLabel}>Address</Text>
        <Text style={shared.address}>{state.pairing.baseUrl}</Text>

        <Pressable
          style={[styles.secondaryButton, state.checkBusy ? styles.buttonDisabled : undefined]}
          onPress={() => void state.runConnectionCheck()}
          disabled={state.checkBusy}
        >
          <Text style={styles.secondaryButtonText}>
            {state.checkBusy ? 'Checking…' : 'Check connection'}
          </Text>
        </Pressable>

        {state.connectionLine ? (
          <Text style={shared.healthMono}>{state.connectionLine}</Text>
        ) : null}
        {state.checkError ? <Text style={styles.errorText}>{state.checkError}</Text> : null}
      </View>

      <Text style={shared.sectionTitle}>Playback</Text>
      <View style={shared.card}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Quality</Text>
          <Text style={styles.rowValue}>{QUALITY_READ_ONLY_LABEL}</Text>
        </View>
        <Pressable onPress={() => void state.cycleSubtitleMode()}>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Subtitles</Text>
            <Text style={styles.rowValueTap}>
              {subtitleModeLabel(state.prefs.subtitleMode)}
            </Text>
          </View>
        </Pressable>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Audio language</Text>
          <Text style={styles.rowValue}>
            {audioLanguageLabel(state.prefs.audioLanguage)} (design-ahead)
          </Text>
        </View>
      </View>

      {state.client !== null ? (
        <SettingsWhereToWatchSection client={state.client} store={state.kvStore} />
      ) : null}

      <Text style={shared.sectionTitle}>About</Text>
      <View style={shared.card}>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Version</Text>
          <Text style={styles.rowValue}>
            {formatAboutVersion(getMobileAppVersion(), apiVersion)}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Runtime</Text>
          <Text style={styles.rowValue}>{state.aboutRows.runtimeVersion}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Channel</Text>
          <Text style={styles.rowValue}>{state.aboutRows.channel}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Update ID</Text>
          <Text style={styles.rowValue}>{state.aboutRows.updateId}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.rowLabel}>Bundle</Text>
          <Text style={styles.rowValue}>{state.aboutRows.bundle}</Text>
        </View>
        <Pressable
          style={[
            styles.secondaryButton,
            state.updateCheckDisabled ? styles.buttonDisabled : undefined,
          ]}
          onPress={() => void state.runUpdateCheck()}
          disabled={state.updateCheckDisabled}
        >
          <Text style={styles.secondaryButtonText}>
            {state.updateCheckBusy ? 'Checking…' : 'Check for updates'}
          </Text>
        </Pressable>
        {state.statusLine ? <Text style={shared.healthMono}>{state.statusLine}</Text> : null}
        {state.errorLine ? <Text style={styles.errorText}>{state.errorLine}</Text> : null}
        {state.showRestart ? (
          <Pressable
            style={styles.secondaryButton}
            onPress={() => void state.applyRestart()}
            disabled={state.updateCheckBusy}
          >
            <Text style={styles.secondaryButtonText}>Restart to apply</Text>
          </Pressable>
        ) : null}
        <Pressable
          style={styles.linkButton}
          onPress={() => { state.setLicensesOpen(true); }}
        >
          <Text style={styles.linkButtonText}>Open-source licenses</Text>
        </Pressable>
      </View>

      <SettingsUnpairSection
        serverName={serverName}
        unpairBusy={state.unpairBusy}
        unpairUi={state.unpairUi}
        onUnpair={state.onUnpair}
        onForgetLocally={state.onForgetLocally}
      />

      <Modal
        visible={state.licensesOpen}
        animationType="slide"
        onRequestClose={() => { state.setLicensesOpen(false); }}
      >
        <View style={[styles.modalRoot, { paddingTop: Math.max(insets.top, spacing.lg) }]}>
          <Text style={shared.screenTitle}>Open-source licenses</Text>
          <ScrollView contentContainerStyle={styles.modalContent}>
            {OPEN_SOURCE_LICENSES.map((entry) => (
              <View key={entry.name} style={styles.licenseBlock}>
                <Text style={styles.licenseName}>{entry.name}</Text>
                <Text style={styles.licenseMeta}>
                  {entry.license} · {entry.notice}
                </Text>
              </View>
            ))}
          </ScrollView>
          <Pressable
            style={styles.secondaryButton}
            onPress={() => { state.setLicensesOpen(false); }}
          >
            <Text style={styles.secondaryButtonText}>Close</Text>
          </Pressable>
        </View>
      </Modal>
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
  headline: {
    flex: 1,
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    lineHeight: 22,
  },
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
  },
  rowValue: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    textAlign: 'right',
    flexShrink: 1,
  },
  rowValueTap: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.accent,
    textAlign: 'right',
  },
  secondaryButton: {
    marginTop: spacing.sm,
    alignSelf: 'flex-start',
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  secondaryButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  linkButton: {
    marginTop: spacing.sm,
  },
  linkButtonText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.accent,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  errorText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
  },
  modalRoot: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  modalContent: {
    gap: spacing.lg,
    paddingBottom: spacing.lg,
  },
  licenseBlock: {
    gap: spacing.xs,
  },
  licenseName: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  licenseMeta: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
})