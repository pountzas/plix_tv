export function invokeErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === 'string' && error !== '') {
    return error
  }
  if (error instanceof Error && error.message !== '') {
    return error.message
  }
  return fallback
}