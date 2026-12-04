import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { useCallback, useEffect, useRef } from 'react'
import { layoutRectToPhysicalBounds } from '../lib/videoBounds'

type EmbeddedVideoSurfaceProps = {
  streamUrl: string | null
  startMs?: number | null
}

export function EmbeddedVideoSurface({
  streamUrl,
  startMs = null,
}: EmbeddedVideoSurfaceProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const mountedRef = useRef(true)

  const syncBounds = useCallback(async () => {
    if (!mountedRef.current) {
      return
    }
    const host = hostRef.current
    if (!host) {
      return
    }
    const rect = host.getBoundingClientRect()
    const appWindow = getCurrentWindow()
    const scaleFactor = await appWindow.scaleFactor()
    // Mounted flag can clear while awaiting scaleFactor().
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- ref flips across await
    if (!mountedRef.current) {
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
  }, [])

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      void invoke('player_stop')
    }
  }, [])

  useEffect(() => {
    if (streamUrl == null) {
      return
    }

    document.documentElement.classList.add('player-active')
    let cancelled = false

    void (async () => {
      await syncBounds()
      // Cleanup can set cancelled while syncBounds awaits.
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- cancelled flips in effect cleanup
      if (cancelled) {
        return
      }
      const start = startMs != null && startMs > 0 ? startMs : null
      await invoke('player_load', {
        url: streamUrl,
        startMs: start,
      })
    })()

    return () => {
      cancelled = true
      document.documentElement.classList.remove('player-active')
    }
  }, [streamUrl, startMs, syncBounds])

  useEffect(() => {
    if (streamUrl == null) {
      return
    }

    void syncBounds()

    const appWindow = getCurrentWindow()
    const onScroll = () => {
      void syncBounds()
    }
    document.addEventListener('scroll', onScroll, {
      capture: true,
      passive: true,
    })

    const unlistenResize = appWindow.onResized(() => {
      void syncBounds()
    })
    const unlistenScale = appWindow.onScaleChanged(() => {
      void syncBounds()
    })

    const observer = new ResizeObserver(() => {
      void syncBounds()
    })
    const host = hostRef.current
    if (host) {
      observer.observe(host)
    }

    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true })
      void unlistenResize.then((unlisten) => {
        unlisten()
      })
      void unlistenScale.then((unlisten) => {
        unlisten()
      })
      observer.disconnect()
    }
  }, [streamUrl, syncBounds])

  return (
    <div
      ref={hostRef}
      className="player-video-surface"
      data-testid="embedded-video-surface"
    />
  )
}