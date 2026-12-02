import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { MovieDto, ShowDto } from '../api/types'
import {
  loadPairing,
  type KeyValueStore,
  type PairingState,
} from '../pairing/pairingStore'
import { createSecureStoreAdapter } from '../pairing/secureStoreAdapter'
import {
  applySearchChip,
  filterLibrary,
  type SearchChip,
  type SearchLibraryItem,
  searchChipCounts,
} from '../search/filterLibrary'
import {
  clearRecentSearches,
  loadRecentSearches,
  pushRecentSearch,
} from '../search/recentSearches'
import {
  kindTagLabel,
  movieSearchSubtitle,
  noMatchesMessage,
  searchChipLabel,
  showSearchSubtitle,
} from '../search/searchCopy'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { moviePosterSource } from './libraryRows'

type SearchScreenProps = {
  onNeedPair: () => void
  onOpenMovie: (movieId: string, title: string) => void
  onOpenShow: (showId: string) => void
  store?: KeyValueStore
}

export function SearchScreen({
  onNeedPair,
  onOpenMovie,
  onOpenShow,
  store,
}: SearchScreenProps) {
  const [pairing, setPairing] = useState<PairingState | undefined>(undefined)
  const [query, setQuery] = useState('')
  const [chip, setChip] = useState<SearchChip>('all')
  const [recent, setRecent] = useState<string[]>([])

  const kv = useMemo(() => store ?? createSecureStoreAdapter(), [store])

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
      let storedRecent: string[] = []
      try {
        storedRecent = await loadRecentSearches(kv)
      } catch {
        storedRecent = []
      }
      if (cancelled) {
        return
      }
      setPairing(loaded)
      setRecent(storedRecent)
    })()
    return () => {
      cancelled = true
    }
  }, [kv, onNeedPair])

  const moviesQuery = useQuery({
    queryKey: ['movies', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async (): Promise<MovieDto[]> => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
      })
      return client.listMovies()
    },
  })

  const showsQuery = useQuery({
    queryKey: ['shows', pairing?.baseUrl, pairing?.token],
    enabled: pairing !== undefined && pairing !== null,
    queryFn: async (): Promise<ShowDto[]> => {
      if (pairing === undefined || pairing === null) {
        return []
      }
      const client = createClient({
        baseUrl: pairing.baseUrl,
        token: pairing.token,
        certSha256: pairing.certSha256,
      })
      return client.listShows()
    },
  })

  const filtered = useMemo(
    () => filterLibrary(query, moviesQuery.data ?? [], showsQuery.data ?? []),
    [query, moviesQuery.data, showsQuery.data],
  )

  const counts = useMemo(() => searchChipCounts(filtered), [filtered])

  const visible = useMemo(
    () => applySearchChip(filtered, chip),
    [filtered, chip],
  )

  const persistQuery = useCallback(async () => {
    const next = await pushRecentSearch(query, kv)
    setRecent(next)
  }, [kv, query])

  const onClearRecent = useCallback(async () => {
    await clearRecentSearches(kv)
    setRecent([])
  }, [kv])

  const onSelectRecent = useCallback((value: string) => {
    setQuery(value)
  }, [])

  const chips: SearchChip[] = ['all', 'movies', 'shows']

  if (pairing === undefined || pairing === null) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.accent} />
      </View>
    )
  }

  const loading = moviesQuery.isPending || showsQuery.isPending
  const loadError =
    moviesQuery.isError || showsQuery.isError
      ? moviesQuery.error instanceof Error
        ? moviesQuery.error.message
        : showsQuery.error instanceof Error
          ? showsQuery.error.message
          : 'Failed to load library'
      : null

  const trimmedQuery = query.trim()
  const showEmpty =
    !loading &&
    loadError === null &&
    trimmedQuery !== '' &&
    visible.length === 0

  return (
    <View style={styles.container}>
      <Text style={styles.screenTitle}>Search</Text>
      <Text style={styles.hint}>
        Filters movies and TV shows on this phone. No server search endpoint yet.
      </Text>
      <TextInput
        style={styles.input}
        placeholder="Search movies and TV shows"
        placeholderTextColor={colors.textSubtle}
        value={query}
        onChangeText={setQuery}
        onSubmitEditing={() => {
          void persistQuery()
        }}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Search query"
      />
      {recent.length > 0 ? (
        <View style={styles.recentBlock}>
          <View style={styles.recentHeader}>
            <Text style={styles.recentTitle}>Recent searches</Text>
            <Pressable onPress={() => void onClearRecent()} accessibilityRole="button">
              <Text style={styles.clearRecent}>Clear</Text>
            </Pressable>
          </View>
          <View style={styles.recentChips}>
            {recent.map((entry) => (
              <Pressable
                key={entry}
                style={styles.recentChip}
                onPress={() => onSelectRecent(entry)}
                accessibilityRole="button"
              >
                <Text style={styles.recentChipText}>{entry}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      <View style={styles.chipRow}>
        {chips.map((value) => {
          const active = chip === value
          const count =
            value === 'all'
              ? counts.all
              : value === 'movies'
                ? counts.movies
                : counts.shows
          return (
            <Pressable
              key={value}
              style={[styles.chip, active ? styles.chipActive : null]}
              onPress={() => setChip(value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
                {searchChipLabel(value, count)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {loading ? <ActivityIndicator color={colors.accent} /> : null}
      {loadError !== null ? <Text style={styles.error}>{loadError}</Text> : null}
      {showEmpty ? (
        <Text style={styles.empty}>{noMatchesMessage(trimmedQuery)}</Text>
      ) : null}
      <FlatList
        style={styles.list}
        data={visible}
        keyExtractor={(item) => `${item.kind}:${item.id}`}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <SearchResultRow
            item={item}
            pairing={pairing}
            onPress={() => {
              void persistQuery()
              if (item.kind === 'movie') {
                onOpenMovie(item.id, item.title)
                return
              }
              onOpenShow(item.id)
            }}
          />
        )}
      />
    </View>
  )
}

function SearchResultRow({
  item,
  pairing,
  onPress,
}: {
  item: SearchLibraryItem
  pairing: Exclude<PairingState, null>
  onPress: () => void
}) {
  const subtitle =
    item.kind === 'movie'
      ? movieSearchSubtitle(item.year)
      : showSearchSubtitle(item.seasonCount, item.episodeCount)

  const source = moviePosterSource({ posterUrl: item.posterUrl }, pairing)

  return (
    <Pressable style={styles.row} onPress={onPress} accessibilityRole="button">
      {source === null ? (
        <View style={styles.posterPlaceholder} />
      ) : (
        <Image
          source={source}
          style={styles.poster}
          accessibilityLabel={item.title}
        />
      )}
      <View style={styles.rowBody}>
        <Text style={styles.rowTitle}>{item.title}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{kindTagLabel(item.kind)}</Text>
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: spacing.lg,
    backgroundColor: colors.bg,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  screenTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.title,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  hint: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  input: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginBottom: spacing.md,
  },
  recentBlock: {
    marginBottom: spacing.md,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  recentTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
  },
  clearRecent: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  recentChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  recentChip: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  recentChipText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  chip: {
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    backgroundColor: colors.accentBg,
    borderColor: colors.accent,
  },
  chipText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    fontWeight: '500',
  },
  chipTextActive: {
    color: colors.accent,
    fontWeight: '600',
  },
  list: {
    flex: 1,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowBody: {
    flex: 1,
    justifyContent: 'center',
  },
  rowTitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.text,
    marginBottom: spacing.xs,
  },
  rowSubtitle: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    marginBottom: spacing.xs,
  },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  tagText: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textSubtle,
  },
  poster: {
    width: 48,
    height: 72,
    borderRadius: radius.sm,
  },
  posterPlaceholder: {
    width: 48,
    height: 72,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  empty: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.textMuted,
    marginBottom: spacing.md,
  },
  error: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    color: colors.danger,
    marginBottom: spacing.md,
  },
})