import type { GreekFreeTvChannelDto, GreekFreeTvChannelId } from '../api/types'

export const GREEK_FREE_TV_CHANNEL_CHIPS: readonly {
  id: GreekFreeTvChannelId
  label: string
}[] = [
  { id: 'mega', label: 'Mega' },
  { id: 'open', label: 'Open' },
  { id: 'alpha', label: 'Alpha' },
  { id: 'star', label: 'Star' },
  { id: 'skai', label: 'Skai' },
  { id: 'ant1', label: 'ANT1' },
  { id: 'ertflix', label: 'ERTFLIX' },
]

export type GreekFreeTvChannelFilter = GreekFreeTvChannelId | 'all'

export function channelChipLabel(channelId: string): string {
  const match = GREEK_FREE_TV_CHANNEL_CHIPS.find(
    (chip) => chip.id === channelId,
  )
  return match?.label ?? channelId
}

export function filterChipLabel(chip: GreekFreeTvChannelFilter): string {
  if (chip === 'all') {
    return 'All channels'
  }
  return channelChipLabel(chip)
}

export function distinctChannelCount(
  items: readonly GreekFreeTvChannelDto[],
): number {
  return new Set(items.map((item) => item.channelId)).size
}

export function greekFreeTvShowsHeading(
  showCount: number,
  channelCount: number,
): string {
  return `${String(showCount)} shows · ${String(channelCount)} channels`
}

export function filterGreekFreeTvCatalog(
  items: readonly GreekFreeTvChannelDto[],
  filter: GreekFreeTvChannelFilter,
): GreekFreeTvChannelDto[] {
  if (filter === 'all') {
    return [...items]
  }
  return items.filter((item) => item.channelId === filter)
}

export function channelFiltersForCatalog(
  items: readonly GreekFreeTvChannelDto[],
): GreekFreeTvChannelFilter[] {
  const ids = new Set(items.map((item) => item.channelId))
  const chips: GreekFreeTvChannelFilter[] = ['all']
  for (const chip of GREEK_FREE_TV_CHANNEL_CHIPS) {
    if (ids.has(chip.id)) {
      chips.push(chip.id)
    }
  }
  return chips
}