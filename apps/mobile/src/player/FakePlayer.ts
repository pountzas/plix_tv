import type { MediaPlayer } from './MediaPlayer'

export class FakePlayer implements MediaPlayer {
  lastUrl: string | null = null
  loadCalled = false
  positionMs = 0

  load(url: string): void {
    this.loadCalled = true
    this.lastUrl = url
  }

  getPositionMs(): number {
    return this.positionMs
  }
}
