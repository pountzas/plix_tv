import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import App from './App'

describe('App smoke', () => {
  test('renders pair screen when no stored session', () => {
    render(<App />)
    expect(screen.getByTestId('web-tv-shell')).toBeInTheDocument()
    expect(screen.getByTestId('pair-screen')).toBeInTheDocument()
  })
})