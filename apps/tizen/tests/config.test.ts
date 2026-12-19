import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

const configXml = readFileSync(join(import.meta.dirname, '..', 'config.xml'), 'utf8')

const TIZEN_NS = 'http://tizen.org/ns/widgets'

function parseConfigXml(xml: string): Document {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const err = doc.querySelector('parsererror')
  if (err) {
    throw new Error(err.textContent || 'invalid XML')
  }
  return doc
}

describe('config.xml', () => {
  const doc = parseConfigXml(configXml)

  test('declares Samsung TV profile and Tizen 4.0', () => {
    expect(doc.documentElement.tagName).toBe('widget')
    const profile = doc.getElementsByTagNameNS(TIZEN_NS, 'profile')[0]
    expect(profile.getAttribute('name')).toBe('tv-samsung')
    const app = doc.getElementsByTagNameNS(TIZEN_NS, 'application')[0]
    expect(app.getAttribute('required_version')).toBe('4.0')
  })

  test('includes internet and tv.inputdevice privileges', () => {
    const names = Array.from(doc.getElementsByTagName('*'))
      .filter((node) => node.localName === 'privilege')
      .map((node) => node.getAttribute('name'))
    expect(names).toContain('http://tizen.org/privilege/internet')
    expect(names).toContain('http://tizen.org/privilege/tv.inputdevice')
  })

  test('allows LAN access', () => {
    const access = doc.querySelector('access')
    expect(access?.getAttribute('origin')).toBe('*')
    expect(access?.getAttribute('subdomains')).toBe('true')
  })

  test('points content at index.html', () => {
    expect(doc.querySelector('content')?.getAttribute('src')).toBe('index.html')
  })

  test('references the widget icon', () => {
    expect(doc.querySelector('icon')?.getAttribute('src')).toBe('icon.png')
  })
})