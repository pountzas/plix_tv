import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { createClient } from '../api/client'
import type { MemoryItemDto, PlixClient } from '../api/types'
import { StateView } from '../components/StateView'
import type { StoredPairing } from '../pairing/pairingStore'
import { colors, fonts, radius, spacing, typography } from '../theme/tokens'
import { isLikelyNetworkError, libraryOfflineCopy } from './libraryState'
import {
  filterMemoriesByLibrary,
  formatMemoryVideoDuration,
  memoriesEmptyCopy,
  memoriesLibraries,
  memoriesLoadingCopy,
  memoriesMonthSections,
  memoryPlayTitle,
  memoryThumbnailSource,
} from './memoriesBrowse'

type MemoriesBrowseScreenProps = {
  pairing: StoredPairing
  client?: PlixClient
  onOpenPhoto: (memoryId: string) => void
  onPlayVideo: (memoryId: string, title: string) => void
}

type ClientOpts = {
  baseUrl: string
  token: string
  certSha256: string
}

type MemoryTileRow = {
  key: string
  items: MemoryItemDto[]
}

type MemoryBrowseSection = {
  monthKey: string
  heading: string
  data: MemoryTileRow[]
}

const TILES_PER_ROW = 3

function memoryTileRows(items: MemoryItemDto[], monthKey: string): MemoryTileRow[] {
  const rows: MemoryTileRow[] = []
  for (let index = 0; index < items.length; index += TILES_PER_ROW) {
    rows.push({
      key: `${monthKey}-row-${index}`,
      items: items.slice(index, index + TILES_PER_ROW),
    })
  }
  return rows
}

export function MemoriesBrowseScreen({
  pairing,
  client: clientOverride,
  onOpenPhoto,
  onPlayVideo,
}: MemoriesBrowseScreenProps) {
  const [selectedLibraryId, setSelectedLibraryId] = useState<string | null>(null)

  const clientOpts: ClientOpts = useMemo(
    () => ({
      baseUrl: pairing.baseUrl,
      token: pairing.token,
      certSha256: pairing.certSha256,
    }),
    [pairing],
  )

  const plixClient = useMemo(
    () => clientOverride ?? createClient(clientOpts),
    [clientOverride, clientOpts],
  )

  const librariesQuery = useQuery({
    queryKey: ['libraries', clientOpts.baseUrl, clientOpts.token],
    queryFn: () => plixClient.listLibraries(),
  })

  const memoriesQuery = useQuery({
    queryKey: ['memories', clientOpts.baseUrl, clientOpts.token],
    queryFn: () => plixClient.listMemories(),
  })

  const serverQuery = useQuery({
    queryKey: ['server-info', clientOpts.baseUrl, clientOpts.token],
    queryFn: () => plixClient.getServerInfo(),
  })

  const memoryLibraries = useMemo(
    () => memoriesLibraries(librariesQuery.data ?? []),
    [librariesQuery.data],
  )

  const filteredItems = useMemo(() => {
    const items = memoriesQuery.data ?? []
    return filterMemoriesByLibrary(items, selectedLibraryId)
  }, [memoriesQuery.data, selectedLibraryId])

  const sections = useMemo(
  (): MemoryBrowseSection[] =>
      memoriesMonthSections(filteredItems).map((section) => ({
        monthKey: section.monthKey,
        heading: section.heading,
        data: memoryTileRows(section.items, section.monthKey),
      })),
    [filteredItems],
  )

  const loading = memoriesQuery.isLoading || librariesQuery.isLoading
  const offline =
    memoriesQuery.isError && isLikelyNetworkError(memoriesQuery.error)
  const fetchError =
    memoriesQuery.isError && !offline
      ? memoriesQuery.error instanceof Error
        ? memoriesQuery.error.message
        : 'Failed to load memories'
      : null

  const emptyCopy = memoriesEmptyCopy()
  const offlineCopy = libraryOfflineCopy(serverQuery.data?.name ?? 'your PC')

  const retry = () => {
    void memoriesQuery.refetch()
    void librariesQuery.refetch()
    void serverQuery.refetch()
  }

  if (loading) {
    return (
      <StateView
        icon={<ActivityIndicator color={colors.accent} />}
        body={memoriesLoadingCopy()}
      />
    )
  }

  if (offline) {
    return (
      <StateView
        title={offlineCopy.title}
        body={offlineCopy.body}
        action={{
          label: offlineCopy.actionLabel,
          onPress: retry,
        }}
      />
    )
  }

  if (fetchError !== null) {
    return (
      <StateView
        title="Couldn't load memories"
        body={fetchError}
        action={{ label: 'Retry', onPress: retry }}
      />
    )
  }

  const libraryChipsHeader =
    memoryLibraries.length > 1 ? (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
      >
        <LibraryChip
          label="All libraries"
          active={selectedLibraryId === null}
          onPress={() => { setSelectedLibraryId(null); }}
        />
        {memoryLibraries.map((library) => (
          <LibraryChip
            key={library.id}
            label={library.name}
            active={selectedLibraryId === library.id}
            onPress={() => { setSelectedLibraryId(library.id); }}
          />
        ))}
      </ScrollView>
    ) : memoryLibraries.length === 1 ? (
      <View style={styles.singleChipRow}>
        <Text style={styles.libraryLabel}>{memoryLibraries[0].name}</Text>
      </View>
    ) : undefined

  if (filteredItems.length === 0) {
    return (
      <View style={styles.listRoot}>
        {libraryChipsHeader}
        <StateView title={emptyCopy.title} body={emptyCopy.body} />
      </View>
    )
  }

  return (
    <SectionList
      style={styles.listRoot}
      sections={sections}
      keyExtractor={(row) => row.key}
      stickySectionHeadersEnabled={false}
      ListHeaderComponent={libraryChipsHeader}
      renderSectionHeader={({ section }) => (
        <Text style={styles.sectionHeading} accessibilityRole="header">
          {section.heading}
        </Text>
      )}
      renderItem={({ item: row }) => (
        <View style={[styles.grid, styles.row]}>
          {row.items.map((item) => (
            <MemoryTile
              key={item.id}
              item={item}
              pairing={pairing}
              onOpenPhoto={onOpenPhoto}
              onPlayVideo={onPlayVideo}
            />
          ))}
        </View>
      )}
    />
  )
}

function LibraryChip({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      style={[styles.chip, active ? styles.chipActive : null]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
        {label}
      </Text>
    </Pressable>
  )
}

export function MemoryTile({
  item,
  pairing,
  onOpenPhoto,
  onPlayVideo,
}: {
  item: MemoryItemDto
  pairing: StoredPairing
  onOpenPhoto: (memoryId: string) => void
  onPlayVideo: (memoryId: string, title: string) => void
}) {
  const label = memoryPlayTitle(item)
  const videoDuration = formatMemoryVideoDuration(item.durationMs)
  return (
    <Pressable
      style={styles.cell}
      onPress={() => {
        if (item.mediaKind === 'video') {
          onPlayVideo(item.id, label)
        } else {
          onOpenPhoto(item.id)
        }
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      {item.mediaKind === 'video' ? (
        <View style={[styles.thumb, styles.videoPlaceholder]}>
          <Text style={styles.videoPlaceholderPlay}>▶</Text>
          {videoDuration !== '' ? (
            <Text style={styles.videoDuration}>{videoDuration}</Text>
          ) : null}
        </View>
      ) : (
        <Image
          source={memoryThumbnailSource(item.id, pairing)}
          style={styles.thumb}
          resizeMethod="resize"
        />
      )}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  listRoot: {
    flex: 1,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
    paddingRight: spacing.sm,
  },
  singleChipRow: {
    flexDirection: 'row',
    marginBottom: spacing.lg,
  },
  libraryLabel: {
    fontFamily: fonts.sans,
    fontSize: typography.size.caption,
    color: colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  chip: {
    borderRadius: radius.full,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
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
    color: colors.text,
    fontWeight: '600',
  },
  sectionHeading: {
    fontFamily: fonts.sans,
    fontSize: typography.size.body,
    fontWeight: '600',
    color: colors.textMuted,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  row: {
    marginBottom: spacing.sm,
  },
  cell: {
    width: '31.5%',
    aspectRatio: 1,
    position: 'relative',
  },
  thumb: {
    width: '100%',
    height: '100%',
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  videoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceRaised,
  },
  videoPlaceholderPlay: {
    color: colors.textMuted,
    fontSize: typography.size.title,
  },
  videoDuration: {
    position: 'absolute',
    right: spacing.xs,
    bottom: spacing.xs,
    color: colors.text,
    fontSize: typography.size.caption,
    backgroundColor: 'rgba(14, 15, 19, 0.75)',
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
    overflow: 'hidden',
  },
})