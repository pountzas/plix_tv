import type { SettingsCategory } from './settingsCategory'

export function focusIdForCategory(category: SettingsCategory): string {
  return `settings-category-${category}`
}

export const SETTINGS_FOCUS_UNPAIR = 'settings-unpair'
export const SETTINGS_FOCUS_FORGET = 'settings-forget'

export function parseCategoryFocusId(id: string): SettingsCategory | null {
  const prefix = 'settings-category-'
  if (!id.startsWith(prefix)) {
    return null
  }
  const category = id.slice(prefix.length)
  if (
    category === 'server' ||
    category === 'playback' ||
    category === 'devices' ||
    category === 'about'
  ) {
    return category
  }
  return null
}

export function settingsActionFocusIds(input: {
  category: SettingsCategory
  unpairServerError: boolean
}): string[] {
  if (input.category !== 'server') {
    return []
  }
  if (input.unpairServerError) {
    return [SETTINGS_FOCUS_UNPAIR, SETTINGS_FOCUS_FORGET]
  }
  return [SETTINGS_FOCUS_UNPAIR]
}