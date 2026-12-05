import { useEffect } from 'react'
import { putPlaybackProgress } from './putPlaybackProgress'

const PROGRESS_SAVE_INTERVAL_MS = 30_000

export async function savePlaybackProgressNow(options: {
  baseUrl: string
  mediaId: string
  positionMs: number
  durationMs: number
}): Promise<void> {
  if (options.positionMs <= 0) {
    return
  }
  await putPlaybackProgress(
    options.baseUrl,
    options.mediaId,
    options.positionMs,
    options.durationMs,
  )
}

export function usePlayerProgressSave(options: {
  active: boolean
  baseUrl: string
  mediaId: string | null
  positionMs: number
  durationMs: number
  paused: boolean
}): void {
  useEffect(() => {
    if (!options.active || options.mediaId == null) {
      return
    }
    if (!options.paused || options.positionMs <= 0) {
      return
    }
    void putPlaybackProgress(
      options.baseUrl,
      options.mediaId,
      options.positionMs,
      options.durationMs,
    ).catch(() => {
      // Best-effort save on pause.
    })
  }, [
    options.active,
    options.baseUrl,
    options.durationMs,
    options.mediaId,
    options.paused,
    options.positionMs,
  ])

  const {
    active: intervalActive,
    baseUrl: intervalBaseUrl,
    durationMs: intervalDurationMs,
    mediaId: intervalMediaId,
    paused: intervalPaused,
    positionMs: intervalPositionMs,
  } = options

  useEffect(() => {
    if (!intervalActive || intervalMediaId == null || intervalPositionMs <= 0) {
      return
    }
    if (intervalPaused) {
      return
    }
    const timer = window.setInterval(() => {
      void putPlaybackProgress(
        intervalBaseUrl,
        intervalMediaId,
        intervalPositionMs,
        intervalDurationMs,
      ).catch(() => {
        // Best-effort periodic saves.
      })
    }, PROGRESS_SAVE_INTERVAL_MS)
    return () => {
      window.clearInterval(timer)
    }
  }, [
    intervalActive,
    intervalBaseUrl,
    intervalDurationMs,
    intervalMediaId,
    intervalPaused,
    intervalPositionMs,
  ])
}