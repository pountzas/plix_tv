import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Button,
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
import { colors } from '../theme/tokens'
import { PHONE_PAIRING_DEFAULT_BASE_URL } from './phonePairingDefault'

type PairScreenProps = {
  onPaired: () => void
  store?: KeyValueStore
  browse?: () => Promise<DiscoveredService[]>
  serviceRecords?: string
}

export function PairScreen({ onPaired, store, browse, serviceRecords }: PairScreenProps) {
  const [baseUrl, setBaseUrl] = useState(() => {
    if (browse) {
      return PHONE_PAIRING_DEFAULT_BASE_URL
    }
    const [url] = browsePlix(serviceRecords ?? '')
    return url ?? PHONE_PAIRING_DEFAULT_BASE_URL
  })

  useEffect(() => {
    if (!browse) {
      return
    }
    let cancelled = false
    void discoverServerUrl(browse).then((url) => {
      if (!cancelled && url) {
        setBaseUrl(url)
      }
    })
    return () => {
      cancelled = true
    }
  }, [browse])
  const [pin, setPin] = useState('')
  const [deviceName, setDeviceName] = useState('Pixel')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function onSubmit() {
    setError(null)
    setSubmitting(true)
    try {
      const trimmedBaseUrl = baseUrl.trim()
      const client = createClient({ baseUrl: trimmedBaseUrl, token: null })
      const result = await client.completePairing({
        pin: pin.trim(),
        deviceName: deviceName.trim() || 'Pixel',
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
    <View style={styles.container}>
      <Text style={styles.title}>Pair with Plix</Text>
      <TextInput
        style={styles.input}
        value={baseUrl}
        onChangeText={setBaseUrl}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="Server URL"
        placeholderTextColor={colors.textSubtle}
        accessibilityLabel="Server URL"
      />
      <TextInput
        style={styles.input}
        value={pin}
        onChangeText={setPin}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="PIN"
        placeholderTextColor={colors.textSubtle}
        accessibilityLabel="PIN"
        keyboardType="number-pad"
      />
      <TextInput
        style={styles.input}
        value={deviceName}
        onChangeText={setDeviceName}
        placeholder="Device name"
        placeholderTextColor={colors.textSubtle}
        accessibilityLabel="Device name"
      />
      {error !== null ? <Text style={styles.error}>{error}</Text> : null}
      {submitting ? (
        <ActivityIndicator />
      ) : (
        <Button title="Pair" onPress={() => void onSubmit()} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.bg,
  },
  title: {
    fontSize: 22,
    fontWeight: '600',
    marginBottom: 8,
    color: colors.text,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.text,
  },
  error: {
    color: colors.danger,
  },
})
