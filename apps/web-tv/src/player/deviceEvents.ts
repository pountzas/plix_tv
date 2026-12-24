import type { DeviceEvent } from '@plix/api'
import { resolvePlaybackUrl } from './sessionMapper'

export type CastPlayEvent = {
  type: 'Play'
  sessionId: string
  url: string
  startPositionMs: number
}

export type ParsedDeviceEvent =
  | CastPlayEvent
  | { type: 'Pause' }
  | { type: 'Resume' }
  | { type: 'Seek'; positionMs: number }
  | { type: 'Stop'; sessionId?: string }

export function parseDeviceEventPayload(value: unknown): ParsedDeviceEvent | null {
  if (typeof value !== 'object' || value === null) {
    return null
  }
  const record = value as Record<string, unknown>
  const type = record.type
  if (type === 'Play') {
    if (typeof record.sessionId !== 'string' || typeof record.url !== 'string') {
      return null
    }
    const startPositionMs =
      typeof record.startPositionMs === 'number' ? record.startPositionMs : 0
    return {
      type: 'Play',
      sessionId: record.sessionId,
      url: record.url,
      startPositionMs,
    }
  }
  if (type === 'Pause') {
    return { type: 'Pause' }
  }
  if (type === 'Resume') {
    return { type: 'Resume' }
  }
  if (type === 'Seek' && typeof record.positionMs === 'number') {
    return { type: 'Seek', positionMs: record.positionMs }
  }
  if (type === 'Stop') {
    return {
      type: 'Stop',
      sessionId:
        typeof record.sessionId === 'string' ? record.sessionId : undefined,
    }
  }
  return null
}

export function coerceScaffoldDeviceEvent(event: DeviceEvent): ParsedDeviceEvent | null {
  return parseDeviceEventPayload(event)
}

export function absolutePlaybackUrl(serverBase: string, eventUrl: string): string {
  return resolvePlaybackUrl(serverBase, eventUrl)
}

export function shouldIgnoreStop(
  activeSessionId: string | null,
  stopSessionId: string | undefined,
): boolean {
  if (stopSessionId == null) {
    return false
  }
  if (activeSessionId == null) {
    return false
  }
  return stopSessionId !== activeSessionId
}