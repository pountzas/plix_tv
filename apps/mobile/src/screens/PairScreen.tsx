import { useEffect, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import { browsePlix } from '../discovery/browsePlix'
import { discoverServerUrl, type DiscoveredService } from '../discovery/pickServer'
import { savePairing, type KeyValueStore } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { PAIR_SCREEN_COPY } from './pairScreenCopy'
import { normalizePinInput, pinBoxDigits } from './pinInput'
import {
  canSubmitPairing,
  pairButtonAccessibilityState,
  pinEntryAccessibilityValue,
  resolveDeviceNameForPairing,
} from './pairScreenSubmit'
import { isAndroidEmulator } from '../platform/androidEmulator'
import {
  resolveInitialPairingBaseUrl,
  resolvePairingServerPlaceholder,
} from './phonePairingDefault'

import type { ServerPinFormPatch } from '../pairing/applyServerPinQr'

type PairScreenProps = {
  onPaired: () => void
  onScanServerPin?: () => void
  scanPrefill?: ServerPinFormPatch
  store?: KeyValueStore
  browse?: () => Promise<DiscoveredService[]>
  serviceRecords?: string
}

export function PairScreen({
  onPaired,
  onScanServerPin,
  scanPrefill,
  store,
  browse,
  serviceRecords,
}: PairScreenProps) {
  const pinInputRef = useRef<ComponentRef<typeof TextInput>>(null)
  const androidEmulator = isAndroidEmulator()
  const pairingServerPlaceholder = resolvePairingServerPlaceholder(androidEmulator)
  const [baseUrl, setBaseUrl] = useState(() => {
    if (browse) {
      return resolveInitialPairingBaseUrl({
        isAndroidEmulator: androidEmulator,
        browsePlixUrl: null,
      })
    }
    const urls = browsePlix(serviceRecords ?? '')
    const browsePlixUrl = urls.length === 0 ? null : urls[0]
    return resolveInitialPairingBaseUrl({
      isAndroidEmulator: androidEmulator,
      browsePlixUrl,
    })
  })

  useEffect(() => {
    if (!browse) {
      return
    }
    const discoverAliveRef = { current: true }
    void discoverServerUrl(browse).then((url) => {
      if (discoverAliveRef.current && url) {
        setBaseUrl(url)
      }
    })
    return () => {
      discoverAliveRef.current = false
    }
  }, [browse])
  useEffect(() => {
    if (scanPrefill === undefined) {
      return
    }
    setBaseUrl(scanPrefill.baseUrl)
    setPin(scanPrefill.pin)
    setError(null)
  }, [scanPrefill])
  const [pin, setPin] = useState('')
  const [deviceName, setDeviceName] = useState('Pixel')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const pinSlots = pinBoxDigits(pin)
  const canSubmit = canSubmitPairing({ submitting, pin, baseUrl })
  const pairButtonA11y = pairButtonAccessibilityState(canSubmit)
  const pinEntryA11y = pinEntryAccessibilityValue(pin)

  async function onSubmit() {
    if (!canSubmit) {
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const trimmedBaseUrl = baseUrl.trim()
      const normalizedPin = normalizePinInput(pin)
      const client = createClient({ baseUrl: trimmedBaseUrl, token: null })
      const result = await client.completePairing({
        pin: normalizedPin,
        deviceName: resolveDeviceNameForPairing(deviceName),
        deviceKind: 'phone',
      })
      if (trimmedBaseUrl.startsWith('https://') && !result.certSha256) {
        throw new Error('Server did not return certSha256 for HTTPS pairing')
      }
      await savePairing(
        {
          baseUrl: trimmedBaseUrl,
          token: result.token,
          deviceId: result.deviceId,
          certSha256: result.certSha256 ?? '',
        },
        store ?? createSecureStoreAdapter(),
      )
      onPaired()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Pairing failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
      <Text style={styles.title}>{PAIR_SCREEN_COPY.title}</Text>
      <Text style={styles.instructions}>{PAIR_SCREEN_COPY.instructions}</Text>

      <View style={styles.field}>
        <Text style={styles.label}>{PAIR_SCREEN_COPY.serverAddressLabel}</Text>
        <TextInput
          style={[styles.input, styles.monoInput]}
          value={baseUrl}
          onChangeText={setBaseUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={pairingServerPlaceholder}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={PAIR_SCREEN_COPY.serverAddressLabel}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{PAIR_SCREEN_COPY.pinLabel}</Text>
        <Pressable
          style={styles.pinRow}
          accessibilityRole="button"
          accessibilityLabel="PIN entry"
          accessibilityValue={pinEntryA11y}
          onPress={() => pinInputRef.current?.focus()}
        >
          {pinSlots.map((digit, index) => (
            <View key={index} style={styles.pinBox}>
              <Text style={styles.pinDigit}>{digit}</Text>
            </View>
          ))}
        </Pressable>
        <TextInput
          ref={pinInputRef}
          style={styles.hiddenPinInput}
          value={pin}
          onChangeText={(value: string) => { setPin(normalizePinInput(value)); }}
          keyboardType="number-pad"
          autoCapitalize="none"
          autoCorrect={false}
          accessibilityLabel={PAIR_SCREEN_COPY.pinLabel}
          caretHidden
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{PAIR_SCREEN_COPY.deviceNameLabel}</Text>
        <TextInput
          style={styles.input}
          value={deviceName}
          onChangeText={setDeviceName}
          placeholder="Pixel"
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={PAIR_SCREEN_COPY.deviceNameLabel}
        />
        <Text style={styles.deviceCaption}>{PAIR_SCREEN_COPY.deviceKindCaption}</Text>
      </View>

      <Text style={styles.pinHint}>{PAIR_SCREEN_COPY.pinExpiryHint}</Text>

      {onScanServerPin ? (
        <Pressable
          accessibilityRole="button"
          style={styles.scanQrButton}
          onPress={onScanServerPin}
        >
          <Text style={styles.scanQrButtonLabel}>{PAIR_SCREEN_COPY.scanServerPinButton}</Text>
        </Pressable>
      ) : null}

      {error !== null ? <Text style={styles.error}>{error}</Text> : null}

      {submitting ? (
        <View style={styles.submitRow}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.submittingLabel}>{PAIR_SCREEN_COPY.pairingButton}</Text>
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityState={pairButtonA11y}
          onPress={() => void onSubmit()}
          disabled={!canSubmit}
          style={[styles.primaryButton, !canSubmit && styles.primaryButtonDisabled]}
        >
          <Text style={styles.primaryButtonLabel}>{PAIR_SCREEN_COPY.pairButton}</Text>
        </Pressable>
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  container: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.display,
    fontWeight: '700',
    color: colors.text,
  },
  instructions: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    lineHeight: 22,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  field: {
    gap: spacing.sm,
  },
  label: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: typography.size.body,
    fontFamily: fonts.sans,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  monoInput: {
    fontFamily: fonts.mono,
  },
  pinRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    justifyContent: 'space-between',
  },
  pinBox: {
    flex: 1,
    aspectRatio: 0.85,
    maxWidth: 48,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDigit: {
    fontFamily: fonts.mono,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  hiddenPinInput: {
    position: 'absolute',
    opacity: 0,
    width: 1,
    height: 1,
  },
  deviceCaption: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
  },
  pinHint: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    textAlign: 'center',
  },
  scanQrButton: {
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  scanQrButtonLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: colors.accentStrong,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  submitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  submittingLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
})