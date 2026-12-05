import { listen } from '@tauri-apps/api/event'
import { useEffect, useState } from 'react'
import {
  initialMpvPlaybackState,
  reduceMpvPlayerEvent,
  type MpvPlaybackState,
  type MpvPlayerEvent,
} from './mpvPlayerTypes'

export function useMpvPlaybackState(active: boolean): MpvPlaybackState {
  const [state, setState] = useState<MpvPlaybackState>(initialMpvPlaybackState)

  useEffect(() => {
    if (!active) {
      return
    }

    let cancelled = false
    const unlistenPromise = listen<MpvPlayerEvent>('player-mpv', (event) => {
      if (cancelled) {
        return
      }
      setState((previous) => reduceMpvPlayerEvent(previous, event.payload))
    })

    return () => {
      cancelled = true
      void unlistenPromise.then((unlisten) => {
        unlisten()
      })
    }
  }, [active])

  if (!active) {
    return initialMpvPlaybackState()
  }

  return state
}