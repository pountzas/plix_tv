export class ServerUrlSelection {
  private pairing = false

  url: string

  manual = false

  discoveredName: string | null = null

  constructor(initial: string) {
    this.url = initial
  }

  onDiscovered(found: string, displayName?: string | null): void {
    if (this.manual || this.pairing) {
      return
    }
    this.url = found
    if (displayName !== undefined && displayName !== null && displayName.trim().length > 0) {
      this.discoveredName = displayName.trim()
    }
  }

  onManual(typed: string): void {
    if (this.pairing) {
      return
    }
    this.manual = true
    this.url = typed
  }

  beginPairing(): void {
    this.pairing = true
  }

  pairingFailed(): void {
    this.pairing = false
  }

  onPaired(storedUrl: string): void {
    this.url = storedUrl
  }

  reset(): void {
    this.manual = false
    this.pairing = false
    this.discoveredName = null
  }
}