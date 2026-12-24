import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SecureFetchInit } from '../../platform/types'
import { AuthenticatedPoster } from './AuthenticatedPoster'
import { posterRequestKey } from './moviePosterRequest'

function mockPosterResponse(body = 'jpeg'): Response {
  return {
    ok: true,
    blob: async () => new Blob([body], { type: 'image/jpeg' }),
  } as Response
}

type SecureFetch = (init: SecureFetchInit) => Promise<Response>

describe('AuthenticatedPoster', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('fetches with bearer and revokes blob URL on unmount', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const create = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:poster-1')

    const secureFetch = vi.fn(async () => mockPosterResponse()) as SecureFetch
    const request = {
      url: 'http://127.0.0.1:32400/images/m1',
      authorization: 'Bearer test-token',
    }

    const view = render(
      <AuthenticatedPoster
        request={request}
        secureFetch={secureFetch}
        alt="Heat"
        width={140}
        height={210}
      />,
    )

    await waitFor(() => {
      expect(secureFetch).toHaveBeenCalledWith({
        url: request.url,
        headers: { Authorization: request.authorization },
      })
    })

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Heat' })).toHaveAttribute(
        'src',
        'blob:poster-1',
      )
    })

    view.unmount()
    expect(create).toHaveBeenCalled()
    expect(revoke).toHaveBeenCalledWith('blob:poster-1')
    expect(posterRequestKey(request)).toBe(
      'http://127.0.0.1:32400/images/m1|Bearer test-token',
    )
  })

  test('does not show revoked blob while refetching after request change', async () => {
    vi.spyOn(URL, 'createObjectURL')
      .mockReturnValueOnce('blob:first')
      .mockReturnValueOnce('blob:second')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})

    const pendingSecond = { resolve: null as (() => void) | null }
    const secureFetch = vi.fn((init: SecureFetchInit) => {
      if (init.url.includes('m2')) {
        return new Promise<Response>((resolve) => {
          pendingSecond.resolve = () => {
            resolve(mockPosterResponse('second'))
          }
        })
      }
      return Promise.resolve(mockPosterResponse('first'))
    }) as SecureFetch

    const { rerender } = render(
      <AuthenticatedPoster
        request={{
          url: 'http://127.0.0.1:32400/images/m1',
          authorization: 'Bearer t',
        }}
        secureFetch={secureFetch}
        alt="First"
        width={140}
        height={210}
      />,
    )

    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'First' })).toHaveAttribute(
        'src',
        'blob:first',
      )
    })

    rerender(
      <AuthenticatedPoster
        request={{
          url: 'http://127.0.0.1:32400/images/m2',
          authorization: 'Bearer t',
        }}
        secureFetch={secureFetch}
        alt="Second"
        width={140}
        height={210}
      />,
    )

    expect(screen.queryByRole('img')).toBeNull()

    pendingSecond.resolve?.()
    await waitFor(() => {
      expect(screen.getByRole('img', { name: 'Second' })).toHaveAttribute(
        'src',
        'blob:second',
      )
    })
  })
})