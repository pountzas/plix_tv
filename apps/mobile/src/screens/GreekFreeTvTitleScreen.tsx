import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import * as Clipboard from 'expo-clipboard'
import * as Linking from 'expo-linking'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Button,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import { openOfficialGreekTitle } from '../api/openOfficialGreekTitle'
import { officialPlayButtonLabel } from '../api/officialPagePlayback'
import { loadWatchOnPreferences } from './watchOnPreferences'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, spacing, typography } from '../theme/tokens'
import { channelChipLabel } from './greekFreeTvBrowse'
import { PosterTile } from './MoviesGrid'

type GreekFreeTvTitleScreenProps = {
  titleId: string
  onBack: () => void
  store?: KeyValueStore
}

export function GreekFreeTvTitleScreen({
  titleId,
  onBack,
  store,
}: GreekFreeTvTitleScreenProps) {
  const [pairing, setPairing] = useState<PairingState>(null)
  const [watchRegion, setWatchRegion] = useState('GR')
  const [openFailure, setOpenFailure] = useState<{
    url: string
    message: string
  } | null>(null)
  const queryClient = useQueryClient()

  useEffect(() => {
    void (async () => {
      const kv = store ?? createSecureStoreAdapter()
      const [loadedPairing, prefs] = await Promise.all([
        loadPairing(kv),
        loadWatchOnPreferences(kv),
      ])
      setPairing(loadedPairing)
      setWatchRegion(prefs.region)
    })()
  }, [store])

  const clientOpts =
    pairing === null
      ? null
      : {
          baseUrl: pairing.baseUrl,
          token: pairing.token,
          certSha256: pairing.certSha256,
        }

  const catalogQuery = useQuery({
    queryKey: ['greek-free-tv', watchRegion, clientOpts?.token],
    enabled: clientOpts !== null,
    queryFn: async () => {
      if (clientOpts === null) {
        return []
      }
      return createClient(clientOpts).listGreekFreeTvChannels(watchRegion)
    },
  })

  const item = catalogQuery.data?.find((row) => row.id === titleId)

  const markWatched = useMutation({
    mutationFn: async () => {
      if (clientOpts === null || item == null) {
        return
      }
      await createClient(clientOpts).putOfficialPageProgress(item.id, {
        watched: true,
      })
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['greek-free-tv'] })
      void queryClient.invalidateQueries({ queryKey: ['continue-watching'] })
    },
  })

  async function playOfficial() {
    if (clientOpts === null || item == null) {
      return
    }
    setOpenFailure(null)
    const client = createClient(clientOpts)
    const result = await openOfficialGreekTitle({
      mediaId: item.id,
      officialPageUrl: item.officialPageUrl,
      recordOpened: async (mediaId) => {
        await client.putOfficialPageProgress(mediaId, { opened: true })
      },
      openUrl: (url) => Linking.openURL(url),
    })
    if (!result.ok) {
      setOpenFailure({ url: result.url, message: result.message })
      return
    }
    void queryClient.invalidateQueries({ queryKey: ['continue-watching'] })
  }

  if (pairing === null || catalogQuery.isLoading || item == null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const playLabel = officialPlayButtonLabel(item.channelId)

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Button title="Back" onPress={onBack} />
      <Text style={styles.title}>{item.title}</Text>
      <Text style={styles.channel}>{channelChipLabel(item.channelId)}</Text>

      {openFailure != null ? (
        <View style={styles.banner} accessibilityRole="alert">
          <Text style={styles.bannerText}>{openFailure.message}</Text>
          <Button title="Try again" onPress={() => { void playOfficial(); }} />
          <Button
            title="Copy link"
            onPress={() => { void Clipboard.setStringAsync(openFailure.url); }}
          />
        </View>
      ) : null}

      <PosterTile
        title={item.title}
        posterUrl={
          item.posterImageId != null
            ? `/images/${item.posterImageId}`
            : null
        }
        pairing={pairing}
      />

      <Button title={playLabel} onPress={() => { void playOfficial(); }} />
      {!item.watched ? (
        <Button
          title="Mark as watched"
          onPress={() => { markWatched.mutate(); }}
        />
      ) : null}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  title: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
  },
  channel: {
    fontFamily: fonts.sans,
    color: colors.textMuted,
  },
  banner: {
    padding: spacing.md,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.danger,
    gap: spacing.sm,
  },
  bannerText: {
    fontFamily: fonts.sans,
    color: colors.text,
  },
})