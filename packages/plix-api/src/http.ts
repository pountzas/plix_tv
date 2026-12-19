import { PlixHttpError } from './types.js'

export function joinUrl(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}`
}

export async function readJson<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export function assertOk(response: Response): void {
  if (response.ok) {
    return
  }
  throw new PlixHttpError(response.status)
}