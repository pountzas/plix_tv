export function libraryLoadingCopy(): string {
  return 'Loading movies…'
}

export function libraryEmptyCopy(): { title: string; body: string } {
  return {
    title: 'No movies yet',
    body: 'Add a movies folder in Plix on your PC, then scan your libraries.',
  }
}

export function libraryOfflineCopy(serverName: string): {
  title: string
  body: string
  actionLabel: string
} {
  const name = serverName.trim() !== '' ? serverName.trim() : 'your PC'
  return {
    title: `Can't reach ${name}`,
    body: `Check the PC is on, Plix TV is running in the tray, and you're on the same Wi-Fi`,
    actionLabel: 'Retry',
  }
}

export function isLikelyNetworkError(error: unknown): boolean {
  if (error instanceof TypeError) {
    return true
  }
  if (error instanceof Error) {
    const msg = error.message.toLowerCase()
    if (msg.includes('network request failed') || msg.includes('failed to fetch')) {
      return true
    }
    if (msg.includes('network') || msg.includes('econnrefused') || msg.includes('timeout')) {
      return true
    }
    if (/\bfailed:\s*(502|503|504)\b/.test(msg)) {
      return true
    }
  }
  return false
}