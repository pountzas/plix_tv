export type FocusRect = {
  id: string
  x: number
  y: number
  width: number
  height: number
}

export type FocusDirection = 'left' | 'up' | 'right' | 'down'

function center(rect: FocusRect): { x: number; y: number } {
  return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
}

function distanceAlongPrimary(
  from: FocusRect,
  to: FocusRect,
  direction: FocusDirection,
): number | null {
  const a = center(from)
  const b = center(to)
  if (direction === 'left' && b.x >= a.x) {
    return null
  }
  if (direction === 'right' && b.x <= a.x) {
    return null
  }
  if (direction === 'up' && b.y >= a.y) {
    return null
  }
  if (direction === 'down' && b.y <= a.y) {
    return null
  }
  const dx = Math.abs(a.x - b.x)
  const dy = Math.abs(a.y - b.y)
  const primary =
    direction === 'left' || direction === 'right' ? dx : dy
  const perpendicular =
    direction === 'left' || direction === 'right' ? dy : dx
  return primary + perpendicular * 100
}

export function findNextFocus(
  nodes: FocusRect[],
  currentId: string,
  direction: FocusDirection,
): string | null {
  const current = nodes.find((node) => node.id === currentId)
  if (!current) {
    return null
  }
  let bestId: string | null = null
  let bestScore = Infinity
  for (const candidate of nodes) {
    if (candidate.id === currentId) {
      continue
    }
    const score = distanceAlongPrimary(current, candidate, direction)
    if (score === null || score >= bestScore) {
      continue
    }
    bestScore = score
    bestId = candidate.id
  }
  return bestId
}