export function resolveOpenShowId(
  incoming: string | undefined,
  current: string | null,
): string | null {
  if (incoming !== undefined) {
    return incoming
  }
  return current
}