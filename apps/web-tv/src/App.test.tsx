import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import App from './App'

describe('App smoke', () => {
  test('renders 1920x1080 shell placeholder', () => {
    render(<App />)
    expect(screen.getByTestId('web-tv-shell')).toBeInTheDocument()
    expect(screen.getByText('Plix Web TV')).toBeInTheDocument()
  })
})