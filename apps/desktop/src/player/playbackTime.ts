function padTwo(value: number): string {
  return value.toString().padStart(2, '0')
}

export function formatPlaybackClockMs(ms: number): string {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const hours = Math.floor(totalMinutes / 60)
  if (hours > 0) {
    return `${hours}:${padTwo(minutes)}:${padTwo(seconds)}`
  }
  return `${minutes}:${padTwo(seconds)}`
}

export function formatRemainingClockMs(remainingMs: number): string {
  return `-${formatPlaybackClockMs(remainingMs)}`
}

export function formatPlaybackRange(elapsedMs: number, durationMs: number): string {
  const remaining = Math.max(0, durationMs - elapsedMs)
  return `${formatPlaybackClockMs(elapsedMs)} / ${formatRemainingClockMs(remaining)}`
}