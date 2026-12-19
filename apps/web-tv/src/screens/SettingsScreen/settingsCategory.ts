export const SETTINGS_CATEGORIES = ['server', 'playback', 'devices', 'about'] as const
export type SettingsCategory = (typeof SETTINGS_CATEGORIES)[number]

export function settingsCategoryLabel(category: SettingsCategory): string {
  switch (category) {
    case 'server':
      return 'Server'
    case 'playback':
      return 'Playback'
    case 'devices':
      return 'Devices'
    case 'about':
      return 'About'
    default: {
      const _exhaustive: never = category
      return _exhaustive
    }
  }
}