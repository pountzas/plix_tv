import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import { useCallback, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { StoredPairing } from '../pairing/pairingStore'
import { classifyQrScan } from '../pairing/classifyQrScan'
import { pushTvSetupFromPhone } from '../pairing/pushTvSetupFromPhone'
import type { ServerPinFormPatch } from '../pairing/applyServerPinQr'
import { applyServerPinQrScan } from '../pairing/applyServerPinQr'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import type { QrScanKind } from '../navigation/appScreen'
import { QR_SCAN_COPY } from './qrScanCopy'

type QrScanScreenProps = {
  mode: QrScanKind
  pairing: StoredPairing
  onCancel: () => void
  onTvSetupComplete: () => void
  onServerPinScanned: (patch: ServerPinFormPatch) => void
}

export function QrScanScreen({
  mode,
  pairing,
  onCancel,
  onTvSetupComplete,
  onServerPinScanned,
}: QrScanScreenProps) {
  const [permission, requestPermission] = useCameraPermissions()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const handledRef = useRef(false)

  const title =
    mode === 'tv-setup' ? QR_SCAN_COPY.tvSetupTitle : QR_SCAN_COPY.serverPinTitle
  const instructions =
    mode === 'tv-setup'
      ? QR_SCAN_COPY.tvSetupInstructions
      : QR_SCAN_COPY.serverPinInstructions

  const onBarcode = useCallback(
    (raw: string) => {
      if (handledRef.current || busy) {
        return
      }
      const classified = classifyQrScan(raw)
      if (classified === null) {
        setError(QR_SCAN_COPY.invalidQr)
        return
      }
      if (classified.kind !== mode) {
        setError(QR_SCAN_COPY.wrongQrKind)
        return
      }
      if (mode === 'server-pin') {
        const patch = applyServerPinQrScan(raw)
        if (patch === null) {
          setError(QR_SCAN_COPY.invalidQr)
          return
        }
        handledRef.current = true
        onServerPinScanned(patch)
        return
      }
      if (classified.kind !== 'tv-setup') {
        return
      }
      const tvPayload = classified.payload
      handledRef.current = true
      setBusy(true)
      setError(null)
      void (async () => {
        try {
          const client = createClient({
            baseUrl: pairing.baseUrl,
            token: pairing.token,
            certSha256: pairing.certSha256,
          })
          await pushTvSetupFromPhone({
            payload: tvPayload,
            baseUrl: pairing.baseUrl,
            client,
            ...(pairing.certSha256
              ? { certSha256: pairing.certSha256 }
              : {}),
          })
          onTvSetupComplete()
        } catch {
          handledRef.current = false
          setError(QR_SCAN_COPY.pushFailed)
        } finally {
          setBusy(false)
        }
      })()
    },
    [busy, mode, onServerPinScanned, onTvSetupComplete, pairing],
  )

  if (permission === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  if (!permission.granted) {
    return (
      <View style={styles.container} testID="qr-scan-denied">
        <Text style={styles.title}>{QR_SCAN_COPY.cameraDeniedTitle}</Text>
        <Text style={styles.instructions}>{QR_SCAN_COPY.cameraDeniedInstructions}</Text>
        {error !== null ? <Text style={styles.error}>{error}</Text> : null}
        <Pressable
          accessibilityRole="button"
          style={styles.primaryButton}
          onPress={() => {
            if (permission.canAskAgain) {
              void requestPermission()
            } else {
              void Linking.openSettings()
            }
          }}
        >
          <Text style={styles.primaryButtonLabel}>{QR_SCAN_COPY.openSettings}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={onCancel}>
          <Text style={styles.secondaryButtonLabel}>{QR_SCAN_COPY.goBack}</Text>
        </Pressable>
      </View>
    )
  }

  return (
    <View style={styles.container} testID="qr-scan-active">
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.instructions}>{instructions}</Text>
      <View style={styles.cameraFrame}>
        <CameraView
          style={styles.camera}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={(scan: BarcodeScanningResult) => {
            const raw = scan.data
            if (typeof raw === 'string') {
              onBarcode(raw)
            }
          }}
        />
        {busy ? (
          <View style={styles.busyOverlay}>
            <ActivityIndicator color={colors.accent} />
            <Text style={styles.busyLabel}>{QR_SCAN_COPY.pushing}</Text>
          </View>
        ) : null}
      </View>
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      <Pressable accessibilityRole="button" style={styles.secondaryButton} onPress={onCancel}>
        <Text style={styles.secondaryButtonLabel}>{QR_SCAN_COPY.goBack}</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.lg,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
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
  },
  cameraFrame: {
    flex: 1,
    minHeight: 280,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  camera: {
    flex: 1,
  },
  busyOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  busyLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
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
  },
  primaryButtonLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
  },
  secondaryButton: {
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryButtonLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
  },
})