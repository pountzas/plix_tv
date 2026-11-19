// @vitest-environment node
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = dirname(fileURLToPath(import.meta.url))
const indexCss = readFileSync(resolve(here, 'index.css'), 'utf8')

describe('design tokens', () => {
  it('bundles Inter and Roboto Mono locally without a CDN', () => {
    expect(indexCss).toContain("@import '@fontsource/inter")
    expect(indexCss).toContain("@import '@fontsource/roboto-mono")
    expect(indexCss).not.toMatch(/fonts\.googleapis\.com/)
  })

  it('defines the Paper dark theme variables on :root', () => {
    const expected: Record<string, string> = {
      '--color-bg': '#0e0f13',
      '--color-surface': '#17181f',
      '--color-surface-raised': '#1f2029',
      '--color-border': '#2e303a',
      '--color-text': '#f3f4f6',
      '--color-text-muted': '#9ca3af',
      '--color-text-subtle': '#6b7280',
      '--color-accent': '#c084fc',
      '--color-accent-strong': '#a855f7',
      '--color-danger': '#f87171',
      '--color-success': '#4ade80',
    }
    for (const [name, value] of Object.entries(expected)) {
      expect(indexCss).toContain(`${name}: ${value}`)
    }
  })

  it('wires Inter and Roboto Mono into font family variables', () => {
    expect(indexCss).toContain("--font-sans: 'Inter'")
    expect(indexCss).toContain("--font-mono: 'Roboto Mono'")
  })

  it('sets color-scheme to dark on :root', () => {
    expect(indexCss).toContain('color-scheme: dark;')
  })
})