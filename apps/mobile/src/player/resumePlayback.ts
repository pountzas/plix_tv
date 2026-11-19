export async function resolveResumePositionMs(
  _mediaId: string,
  startPositionMs: number | undefined,
  getProgress: (mediaId: string) => Promise<number | null>,
): Promise<number> {
  if (startPositionMs !== undefined) {
    return startPositionMs
  }
  try {
    const saved = await getProgress(_mediaId)
    return saved ?? 0
  } catch {
    return 0
  }
}