import { describe, expect, it, beforeEach } from 'vitest'
import { useAppViewStore, type AppViewId } from './appViewStore'

describe('appViewStore', () => {
  beforeEach(() => {
    useAppViewStore.setState({ view: 'movies' })
  })

  it('defaults to the movies view', () => {
    expect(useAppViewStore.getState().view).toBe('movies')
  })

  it('switches views when setView is called', () => {
    const views: AppViewId[] = [
      'movies',
      'tv-shows',
      'libraries',
      'server-devices',
      'settings',
    ]
    for (const view of views) {
      useAppViewStore.getState().setView(view)
      expect(useAppViewStore.getState().view).toBe(view)
    }
  })
})