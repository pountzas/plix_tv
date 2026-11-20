import type { MediaPlayer } from './MediaPlayer'

export class FakePlayer implements MediaPlayer {
  lastUrl: string | null = null
  loadCalled = false
  positionMs = 0
  durationMs = 0
  playing = false

  async load(url: string): Promise<void> {
    this.loadCalled = true
    this.lastUrl = url
    this.playing = true
  }

  getPositionMs(): number {
    return this.positionMs
  }

  getDurationMs(): number {
    return this.durationMs
  }

  seekToMs(positionMs: number): void {
    this.positionMs = positionMs
  }

  play(): void {
    this.playing = true
  }

  pause(): void {
    this.playing = false
  }

  isPlaying(): boolean {
    return this.playing
  }
}