import type { FocusRect } from '../../focus/spatial'

const BACK_ID = 'show-detail:back'

export const SHOW_DETAIL_BACK_FOCUS_ID = BACK_ID

type ShowDetailFocusLayout = {
  seasonNumbers: number[]
  episodeFocusIds: string[]
  hasResume: boolean
  hasPlayFromStart: boolean
}

export function focusIdForSeasonTab(seasonNumber: number): string {
  return `show-detail:season:${seasonNumber}`
}

export function focusIdForEpisode(episodeId: string): string {
  return `show-detail:episode:${episodeId}`
}

export const SHOW_DETAIL_RESUME_FOCUS_ID = 'show-detail:resume'
export const SHOW_DETAIL_PLAY_START_FOCUS_ID = 'show-detail:play-start'

const SEASON_TAB_WIDTH = 148
const SEASON_TAB_HEIGHT = 56
const SEASON_ROW_Y = 240
const EPISODE_ROW_HEIGHT = 64
const EPISODE_LIST_Y = 320
const ACTION_Y = 180
const ACTION_WIDTH = 220
const ACTION_HEIGHT = 48
const ACTION_GAP = 16

export function buildShowDetailFocusRects(
  layout: ShowDetailFocusLayout,
): FocusRect[] {
  const nodes: FocusRect[] = [
    { id: BACK_ID, x: 0, y: 0, width: 120, height: 48 },
  ]

  let actionX = 0
  if (layout.hasResume) {
    nodes.push({
      id: SHOW_DETAIL_RESUME_FOCUS_ID,
      x: actionX,
      y: ACTION_Y,
      width: ACTION_WIDTH,
      height: ACTION_HEIGHT,
    })
    actionX += ACTION_WIDTH + ACTION_GAP
  }
  if (layout.hasPlayFromStart) {
    nodes.push({
      id: SHOW_DETAIL_PLAY_START_FOCUS_ID,
      x: actionX,
      y: ACTION_Y,
      width: ACTION_WIDTH,
      height: ACTION_HEIGHT,
    })
  }

  layout.seasonNumbers.forEach((seasonNumber, index) => {
    nodes.push({
      id: focusIdForSeasonTab(seasonNumber),
      x: index * (SEASON_TAB_WIDTH + 12),
      y: SEASON_ROW_Y,
      width: SEASON_TAB_WIDTH,
      height: SEASON_TAB_HEIGHT,
    })
  })

  layout.episodeFocusIds.forEach((episodeId, index) => {
    nodes.push({
      id: episodeId,
      x: 0,
      y: EPISODE_LIST_Y + index * EPISODE_ROW_HEIGHT,
      width: 900,
      height: EPISODE_ROW_HEIGHT,
    })
  })

  return nodes
}

export function initialShowDetailFocusId(layout: ShowDetailFocusLayout): string {
  if (layout.hasResume) {
    return SHOW_DETAIL_RESUME_FOCUS_ID
  }
  if (layout.hasPlayFromStart) {
    return SHOW_DETAIL_PLAY_START_FOCUS_ID
  }
  if (layout.episodeFocusIds.length > 0) {
    return layout.episodeFocusIds[0]
  }
  if (layout.seasonNumbers.length > 0) {
    return focusIdForSeasonTab(layout.seasonNumbers[0])
  }
  return BACK_ID
}