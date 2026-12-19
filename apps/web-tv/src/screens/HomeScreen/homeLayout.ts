import { plixSpacing } from '../../theme/tokens'

/** Poster tile size at 1080p (matches Android TV 140×210 dp). */
export const HOME_POSTER_WIDTH = 140
export const HOME_POSTER_HEIGHT = 210

export const HOME_ROW_TITLE_HEIGHT = 28
export const HOME_CARD_CAPTION_HEIGHT = 44
export const HOME_CONTENT_TOP = 72
export const HOME_TAB_HEIGHT = 44
export const HOME_TAB_MIN_WIDTH = 132

export const HOME_POSTER_STEP_X = HOME_POSTER_WIDTH + plixSpacing.md
export const HOME_POSTER_STEP_Y =
  HOME_ROW_TITLE_HEIGHT +
  HOME_POSTER_HEIGHT +
  HOME_CARD_CAPTION_HEIGHT +
  plixSpacing.lg

/** Columns for movies / TV shows grid (flex wrap without CSS grid). */
export const HOME_GRID_COLUMNS = 11

export const HOME_GRID_STEP_X = HOME_POSTER_STEP_X
export const HOME_GRID_STEP_Y =
  HOME_POSTER_HEIGHT + HOME_CARD_CAPTION_HEIGHT + plixSpacing.md