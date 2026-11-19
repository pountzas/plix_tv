import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useEffect, useRef } from 'react'
import { layoutRectToPhysicalBounds } from '../lib/videoBounds'

export type EmbeddedVideoSurfaceProps = {
  streamUrl: string | null
}

export function EmbeddedVideoSurface({ streamUrl }: EmbeddedVideoSurfaceProps) {
  const hostRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (streamUrl == null) {
      void invoke('player_stop')
      return
    }

    let cancelled = false

    const syncPlayback = async () => {
      const host = hostRef.current
      if (!host || cancelled) {
        return
      }
      const rect = host.getBoundingClientRect()
      const scaleFactor = await getCurrentWindow().scaleFactor()
      if (cancelled) {
        return
      }
      const bounds = layoutRectToPhysicalBounds(
        {
          left: rect.left,
          top: rect.top,
          width: rect.width,
          height: rect.height,
        },
        scaleFactor,
      )
      await invoke('player_set_bounds', { bounds })
      await invoke('player_load', { url: streamUrl })
    }

    void syncPlayback()

    const window = getCurrentWindow()
    const unlistenPromise = window.onResized(() => {
      void syncPlayback()
    })
    const observer = new ResizeObserver(() => {
      void syncPlayback()
    })
    const host = hostRef.current
    if (host) {
      observer.observe(host)
    }

    return () => {
      cancelled = true
      observer.disconnect()
      void unlistenPromise.then((unlisten) => {
        unlisten()
      })
      void invoke('player_stop')
    }
  }, [streamUrl])

  return (
    <div
      ref={hostRef}
      className="player-video-surface"
      data-testid="embedded-video-surface"
    />
  )
}