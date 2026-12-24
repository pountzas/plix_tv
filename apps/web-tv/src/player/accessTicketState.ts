import type { MediaAccessTicket } from './mediaAccess'

export type StoredAccessTicket = {
  ticket: string
  expiresAtMs: number
}

const REFRESH_MARGIN_MS = 5 * 60 * 1000

export function accessTicketFromResponse(issued: MediaAccessTicket): StoredAccessTicket {
  const parsed = Date.parse(issued.expiresAt)
  const expiresAtMs = Number.isFinite(parsed)
    ? parsed
    : Date.now() + 6 * 60 * 60 * 1000
  return { ticket: issued.ticket, expiresAtMs }
}

export function accessTicketNeedsRefresh(
  stored: StoredAccessTicket | null,
  nowMs: number = Date.now(),
): boolean {
  if (stored == null) {
    return true
  }
  return stored.expiresAtMs - REFRESH_MARGIN_MS <= nowMs
}

export function msUntilAccessTicketRefresh(
  stored: StoredAccessTicket,
  nowMs: number = Date.now(),
): number {
  return Math.max(0, stored.expiresAtMs - REFRESH_MARGIN_MS - nowMs)
}