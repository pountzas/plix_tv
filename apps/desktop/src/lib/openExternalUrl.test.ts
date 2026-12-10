import { open } from '@tauri-apps/plugin-shell'
import { describe, expect, it, vi } from 'vitest'
import { openExternalUrl } from './openExternalUrl'

describe('openExternalUrl', () => {
  it('opens https URLs via the shell plugin', async () => {
    const shellOpen = vi.mocked(open)
    shellOpen.mockClear()
    await openExternalUrl('https://www.netflix.com/')
    expect(shellOpen).toHaveBeenCalledWith('https://www.netflix.com/')
  })

  it('rejects non-https and invalid URLs without calling open', async () => {
    const shellOpen = vi.mocked(open)
    shellOpen.mockClear()
    const cases = [
      'http://example.com',
      'javascript:alert(1)',
      'file:///etc/passwd',
      'intent://scan/#Intent;scheme=zxing;end',
      'mailto:a@b.c',
      'not a url',
    ]
    for (const url of cases) {
      await expect(openExternalUrl(url)).rejects.toThrow(
        /Only https links can be opened|Invalid URL/,
      )
    }
    expect(shellOpen).not.toHaveBeenCalled()
  })
})