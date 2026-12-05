import { expect, test } from 'vitest'
import type { HealthProbeResult } from '../api/types'
import {
  healthBadgeLabel,
  healthBadgeStyle,
  healthCheckLineForUi,
} from './devicesScreenHealth'

test('health UI shows checking when probe data is still undefined', () => {
  expect(healthBadgeLabel(undefined)).toBe('Checking…')
  expect(healthCheckLineForUi(undefined)).toBe('GET /health · checking…')
  expect(healthBadgeStyle(undefined)).toBe('checking')
})

test('health UI shows online when probe succeeded', () => {
  const data: HealthProbeResult = { online: true, latencyMs: 12 }
  expect(healthBadgeLabel(data)).toBe('Online')
  expect(healthCheckLineForUi(data)).toBe('GET /health · ok · 12 ms')
  expect(healthBadgeStyle(data)).toBe('online')
})

test('health UI shows offline when probe failed', () => {
  const data: HealthProbeResult = { online: false, latencyMs: null }
  expect(healthBadgeLabel(data)).toBe('Offline')
  expect(healthCheckLineForUi(data)).toBe('GET /health · offline')
  expect(healthBadgeStyle(data)).toBe('offline')
})