import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PlixClient } from '../api/types'
import { useWatchOnPreferencesStore } from '../stores/watchOnPreferencesStore'
import { readWatchOnPreferences } from './watchOnPreferences'
import { SettingsWhereToWatchSection } from './SettingsWhereToWatchSection'

function createClient(): PlixClient {
  return {
    listMovies: vi.fn().mockResolvedValue([]),
    getMovieWatchProviders: vi
      .fn()
      .mockResolvedValue({ region: 'GR', providers: [] }),
  } as unknown as PlixClient
}

function renderSection(client: PlixClient = createClient()) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <SettingsWhereToWatchSection client={client} />
    </QueryClientProvider>,
  )
}

describe('SettingsWhereToWatchSection region dialog', () => {
  let showModal: ReturnType<typeof vi.spyOn>
  let close: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    useWatchOnPreferencesStore.setState({
      prefs: readWatchOnPreferences(),
    })
    showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.setAttribute('open', '')
    })
    close = vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.removeAttribute('open')
      this.dispatchEvent(new Event('close', { bubbles: true }))
    })
  })

  afterEach(() => {
    showModal.mockRestore()
    close.mockRestore()
  })

  it('opens_region_picker_with_showModal', async () => {
    renderSection()

    fireEvent.click(await screen.findByRole('button', { name: /Watch region/i }))

    expect(showModal).toHaveBeenCalled()
    expect(await screen.findByRole('heading', { name: 'Watch region' })).toBeTruthy()
  })

  it('closes_region_picker_when_Close_is_clicked', async () => {
    renderSection()

    fireEvent.click(await screen.findByRole('button', { name: /Watch region/i }))
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => {
      expect(close).toHaveBeenCalled()
    })
    expect(screen.queryByRole('heading', { name: 'Watch region' })).toBeNull()
  })

  it('closes_region_picker_on_escape_via_cancel', async () => {
    renderSection()

    fireEvent.click(await screen.findByRole('button', { name: /Watch region/i }))
    const dialog = document.querySelector('dialog.settings-watch-region-dialog')
    expect(dialog).toBeTruthy()
    fireEvent(dialog!, new Event('cancel', { bubbles: true, cancelable: true }))

    await waitFor(() => {
      expect(close).toHaveBeenCalled()
    })
    expect(screen.queryByRole('heading', { name: 'Watch region' })).toBeNull()
  })
})