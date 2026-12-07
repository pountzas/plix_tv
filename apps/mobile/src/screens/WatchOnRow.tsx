import { useQuery } from '@tanstack/react-query'
import * as Linking from 'expo-linking'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, FlatList, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import type { PlixClient, WatchProviderDto } from '../api/types'
import type { KeyValueStore, StoredPairing } from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { openWatchHandoff } from './watchHandoff'
import {
  parseShowAllServices,
  parseSubscribedProviderIds,
  parseWatchRegion,
  resolveJustWatchUrl,
  SHOW_ALL_SERVICES_STORAGE_KEY,
  SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY,
  TMDB_ATTRIBUTION,
  visibleWatchProviders,
  watchProviderLogoUri,
  WATCH_REGION_STORAGE_KEY,
  type WatchOnPreferences,
  shouldShowWatchOnRow,
} from './watchOn'

type WatchOnMediaKind = 'movie' | 'show'

type WatchOnRowProps = {
  mediaKind: WatchOnMediaKind
  mediaId: string
  client: PlixClient
  pairing: StoredPairing
  store?: KeyValueStore
}

async function loadWatchOnPreferences(store: KeyValueStore): Promise<WatchOnPreferences> {
  const [regionRaw, subscribedRaw, showAllRaw] = await Promise.all([
    store.getItem(WATCH_REGION_STORAGE_KEY),
    store.getItem(SUBSCRIBED_PROVIDER_IDS_STORAGE_KEY),
    store.getItem(SHOW_ALL_SERVICES_STORAGE_KEY),
  ])
  return {
    region: parseWatchRegion(regionRaw),
    subscribedProviderIds: parseSubscribedProviderIds(subscribedRaw),
    showAllServices: parseShowAllServices(showAllRaw),
  }
}

export function WatchOnRow({
  mediaKind,
  mediaId,
  client,
  pairing,
  store,
}: WatchOnRowProps) {
  const [prefs, setPrefs] = useState<WatchOnPreferences | null>(null)
  const kv = useMemo(() => store ?? createSecureStoreAdapter(), [store])
  const prefsLoadAliveRef = useRef(true)

  useEffect(() => {
    prefsLoadAliveRef.current = true
    void (async () => {
      const loaded = await loadWatchOnPreferences(kv)
      if (!prefsLoadAliveRef.current) {
        return
      }
      setPrefs(loaded)
    })()
    return () => {
      prefsLoadAliveRef.current = false
    }
  }, [kv])

  const providersQuery = useQuery({
    queryKey: [
      'watch-providers',
      mediaKind,
      pairing.baseUrl,
      pairing.token,
      mediaId,
      prefs?.region,
    ],
    enabled: prefs !== null,
    queryFn: async () => {
      if (prefs === null) {
        throw new Error('prefs not ready')
      }
      if (mediaKind === 'movie') {
        return client.getMovieWatchProviders(mediaId, prefs.region)
      }
      return client.getShowWatchProviders(mediaId, prefs.region)
    },
  })

  const visibleProviders = useMemo(() => {
    if (prefs === null || providersQuery.data === undefined) {
      return []
    }
    return visibleWatchProviders(providersQuery.data.providers, prefs)
  }, [prefs, providersQuery.data])

  if (
    prefs === null ||
    providersQuery.isPending ||
    providersQuery.isError ||
    !shouldShowWatchOnRow(visibleProviders)
  ) {
    return null
  }

  const dto = providersQuery.data
  const justWatchUrl = resolveJustWatchUrl(dto)

  return (
    <View style={styles.block} testID="watch-on-row">
      <View style={styles.headerRow}>
        <Text style={styles.heading} accessibilityRole="header">
          Watch on
        </Text>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel="JustWatch"
          onPress={() => {
            void (async () => {
              const opened = await openExternalUrl(justWatchUrl)
              if (!opened) {
                Alert.alert('JustWatch', 'Could not open JustWatch. Try again later.')
              }
            })()
          }}
        >
          <Text style={styles.justWatch}>JustWatch</Text>
        </Pressable>
      </View>
      <FlatList
        horizontal
        data={visibleProviders}
        keyExtractor={(item) => String(item.providerId)}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.logoRow}
        renderItem={({ item }) => (
          <ProviderLogo
            provider={item}
            pairing={pairing}
            onPress={() => {
              void openWatchHandoff({
                providerId: item.providerId,
                providerName: item.name,
                tmdbWatchUrl: dto.tmdbWatchUrl,
                openUrl: openExternalUrl,
                onPrompt: (prompt, homepageUrl) => {
                  if (homepageUrl !== undefined) {
                    Alert.alert(prompt.title, prompt.message, [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: prompt.openHomepageLabel ?? 'Open website',
                        onPress: () => {
                          void openExternalUrl(homepageUrl)
                        },
                      },
                    ])
                    return
                  }
                  Alert.alert(prompt.title, prompt.message)
                },
              })
            }}
          />
        )}
      />
      <Text style={styles.attribution}>{TMDB_ATTRIBUTION}</Text>
    </View>
  )
}

async function openExternalUrl(url: string): Promise<boolean> {
  try {
    await Linking.openURL(url)
    return true
  } catch {
    return false
  }
}

function ProviderLogo({
  provider,
  pairing,
  onPress,
}: {
  provider: WatchProviderDto
  pairing: StoredPairing
  onPress: () => void
}) {
  const source = watchProviderLogoUri(provider.logoUrl, pairing)
  return (
    <Pressable
      style={styles.logoButton}
      accessibilityRole="button"
      accessibilityLabel={`Watch on ${provider.name}`}
      onPress={onPress}
    >
      {source !== null ? (
        <Image source={source} style={styles.logoImage} resizeMode="contain" />
      ) : (
        <Text style={styles.logoFallback} numberOfLines={2}>
          {provider.name}
        </Text>
      )}
    </Pressable>
  )
}

const LOGO_SIZE = 56

const styles = StyleSheet.create({
  block: {
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.xl,
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '700',
    color: colors.text,
  },
  justWatch: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    fontWeight: '600',
    color: colors.accent,
  },
  logoRow: {
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  logoButton: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  logoImage: {
    width: LOGO_SIZE - spacing.sm,
    height: LOGO_SIZE - spacing.sm,
  },
  logoFallback: {
    fontFamily: fonts.sans,
    fontSize: 10,
    textAlign: 'center',
    color: colors.textMuted,
    paddingHorizontal: spacing.xs,
  },
  attribution: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
    lineHeight: 16,
  },
})