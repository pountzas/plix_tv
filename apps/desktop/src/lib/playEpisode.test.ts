import { describe, expect, it } from 'vitest'
import { episodePlaybackRequest } from './playEpisode'

describe('episodePlaybackRequest', () => {
  it('uses mediaKind episode', () => {
    expect(episodePlaybackRequest('ep-s2e4')).toEqual({
      mediaId: 'ep-s2e4',
      mediaKind: 'episode',
    })
  })
})