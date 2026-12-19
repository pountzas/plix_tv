import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { detectCapabilities } from './capabilities/detect'
import { FocusableTile } from './components/FocusableTile'
import { findNextFocus, type FocusRect } from './focus/spatial'
import { mapKeyCode } from './keys/remoteKeys'
import { createBrowserPlatform } from './platform/browserPlatform'
import { plixColors, plixSafeArea } from './theme/tokens'
import './app.css'

const TILES = [
  { id: 'home', label: 'Home (placeholder)' },
  { id: 'settings', label: 'Settings (placeholder)' },
] as const

const shellStyle: CSSProperties = {
  width: 1920,
  height: 1080,
  boxSizing: 'border-box',
  padding: `${plixSafeArea.vertical}px ${plixSafeArea.horizontal}px`,
  backgroundColor: plixColors.background,
  color: plixColors.textPrimary,
  fontFamily: 'system-ui, sans-serif',
  overflow: 'hidden',
}

export default function App() {
  const platform = useMemo(() => createBrowserPlatform(), [])
  const [focusedId, setFocusedId] = useState<string>(TILES[0].id)
  const [activatedId, setActivatedId] = useState<string | null>(null)

  const codecSummary = useMemo(() => {
    const video = document.createElement('video')
    const caps = detectCapabilities({
      canPlayType: video.canPlayType.bind(video),
    })
    return `${caps.video.join(', ')} / ${caps.audio.join(', ')}`
  }, [])

  const status =
    activatedId === null
      ? `Codecs: ${codecSummary} @ ${platform.getDeviceName()}`
      : `Activated ${activatedId}`

  useEffect(() => {
    platform.registerPlatformKeys()
  }, [platform])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // TV platforms expose legacy keyCode; browser tests use the same map.
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- web TV remote APIs
      const mapped = mapKeyCode('browser', event.keyCode)
      if (!mapped) {
        return
      }
      event.preventDefault()
      if (mapped.action === 'enter') {
        setActivatedId(focusedId)
        return
      }
      if (mapped.action === 'digit') {
        return
      }
      if (
        mapped.action === 'left' ||
        mapped.action === 'right' ||
        mapped.action === 'up' ||
        mapped.action === 'down'
      ) {
        const nodes: FocusRect[] = TILES.map((tile, index) => ({
          id: tile.id,
          x: index * 320,
          y: 0,
          width: 280,
          height: 80,
        }))
        const next = findNextFocus(nodes, focusedId, mapped.action)
        if (next) {
          setFocusedId(next)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [focusedId])

  return (
    <main style={shellStyle} data-testid="web-tv-shell">
      <h1 style={{ marginTop: 0 }}>Plix Web TV</h1>
      <p data-testid="web-tv-status">{status}</p>
      <div>
        {TILES.map((tile) => (
          <FocusableTile
            key={tile.id}
            id={tile.id}
            label={tile.label}
            focused={tile.id === focusedId}
            onActivate={() => {
              setActivatedId(tile.id)
            }}
          />
        ))}
      </div>
    </main>
  )
}