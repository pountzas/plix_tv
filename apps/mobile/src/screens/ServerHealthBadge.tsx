import { Text, View } from 'react-native'
import type { HealthProbeResult } from '../api/types'
import { healthBadgeLabel, healthBadgeStyle } from './devicesScreenHealth'
import { serverConnectionStyles as shared } from './serverConnectionStyles'

export function ServerHealthBadge({ health }: { health: HealthProbeResult | undefined }) {
  const healthStyle = healthBadgeStyle(health)
  return (
    <View
      style={[
        shared.badge,
        healthStyle === 'online'
          ? shared.badgeOnline
          : healthStyle === 'offline'
            ? shared.badgeOffline
            : shared.badgeChecking,
      ]}
    >
      <Text
        style={[
          shared.badgeText,
          healthStyle === 'online'
            ? shared.badgeTextOnline
            : healthStyle === 'offline'
              ? shared.badgeTextOffline
              : shared.badgeTextChecking,
        ]}
      >
        {healthBadgeLabel(health)}
      </Text>
    </View>
  )
}