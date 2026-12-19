import { useEffect, useState, type CSSProperties } from 'react'
import { plixColors } from '../../theme/tokens'
import type { MoviePosterRequest } from './moviePosterRequest'
import type { SecureFetchInit } from '../../platform/types'

export type AuthenticatedPosterProps = {
  request: MoviePosterRequest | null
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  alt: string
  width: number
  height: number
  progressFraction?: number | null
}

const placeholderStyle: CSSProperties = {
  backgroundColor: plixColors.surface,
  display: 'inline-block',
}

export function AuthenticatedPoster({
  request,
  secureFetch,
  alt,
  width,
  height,
  progressFraction: progress,
}: AuthenticatedPosterProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null)
  const posterUrl = request?.url ?? null
  const posterAuth = request?.authorization ?? null

  useEffect(() => {
    if (posterUrl == null || posterAuth == null) {
      return
    }
    let cancelled = false
    let objectUrl: string | null = null

    const load = async () => {
      try {
        const response = await secureFetch({
          url: posterUrl,
          headers: { Authorization: posterAuth },
        })
        if (!response.ok) {
          return
        }
        const blob = await response.blob()
        if (cancelled) {
          return
        }
        objectUrl = URL.createObjectURL(blob)
        setBlobUrl(objectUrl)
      } catch {
        // Keep the placeholder visible when poster fetch fails.
      }
    }

    void load()

    return () => {
      cancelled = true
      if (objectUrl != null) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [posterUrl, posterAuth, secureFetch])

  const src = request == null ? null : blobUrl

  const boxStyle: CSSProperties = {
    ...placeholderStyle,
    width,
    height,
    position: 'relative',
    overflow: 'hidden',
  }

  return (
    <div style={boxStyle} aria-hidden={alt.length === 0}>
      {src != null ? (
        <img
          src={src}
          alt={alt}
          style={{ width, height, display: 'block', objectFit: 'cover' }}
        />
      ) : null}
      {progress != null && progress > 0 ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: 4,
            backgroundColor: 'rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${Math.min(100, Math.max(0, progress * 100))}%`,
              backgroundColor: plixColors.accentStrong,
            }}
          />
        </div>
      ) : null}
    </div>
  )
}