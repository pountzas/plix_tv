import type { MediaPlayer } from './MediaPlayer'
import type { PlayerAudioTrack, PlayerSubtitleTrack } from './playerTracks'

export class FakePlayer implements MediaPlayer {
  lastUrl: string | null = null
  loadCalled = false
  positionMs = 0
  durationMs = 0
  playing = false

  availableAudioTracks: PlayerAudioTrack[] = []
  availableSubtitleTracks: PlayerSubtitleTrack[] = []
  selectedAudioTrack: PlayerAudioTrack | null = null
  selectedSubtitleTrack: PlayerSubtitleTrack | null = null

  private listeners = new Set<() => void>()

  load(url: string): Promise<void> {
    this.loadCalled = true
    this.lastUrl = url
    this.playing = true
    return Promise.resolve()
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

  getAvailableAudioTracks(): PlayerAudioTrack[] {
    return [...this.availableAudioTracks]
  }

  getAvailableSubtitleTracks(): PlayerSubtitleTrack[] {
    return [...this.availableSubtitleTracks]
  }

  getSelectedAudioTrack(): PlayerAudioTrack | null {
    return this.selectedAudioTrack
  }

  getSelectedSubtitleTrack(): PlayerSubtitleTrack | null {
    return this.selectedSubtitleTrack
  }

  setAudioTrack(track: PlayerAudioTrack | null): void {
    this.selectedAudioTrack = track
    this.notify()
  }

  setSubtitleTrack(track: PlayerSubtitleTrack | null): void {
    this.selectedSubtitleTrack = track
    this.notify()
  }

  addTrackChangeListener(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  setAvailableAudioTracks(tracks: PlayerAudioTrack[]): void {
    this.availableAudioTracks = [...tracks]
    this.notify()
  }

  setAvailableSubtitleTracks(tracks: PlayerSubtitleTrack[]): void {
    this.availableSubtitleTracks = [...tracks]
    this.notify()
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener()
    }
  }
}