import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const conflictMarkerLine =
  /^(<<<<<<<|=======|>>>>>>>)(?:\s|$)/

const ignoredDirNames = new Set([
  'node_modules',
  'dist',
  'target',
  '.git',
  'build',
  '.gradle',
])

function listSourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const filePath = path.join(dir, name)
    const stat = statSync(filePath)
    if (stat.isDirectory()) {
      if (ignoredDirNames.has(name)) {
        continue
      }
      out.push(...listSourceFiles(filePath))
      continue
    }
    if (/\.(css|tsx?|json|mjs|rs|toml|yaml|yml)$/.test(name)) {
      out.push(filePath)
    }
  }
  return out
}

describe('apps/ source hygiene', () => {
  it('contains no git merge conflict markers', () => {
    const appsRoot = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      '../..',
    )
    const offenders: string[] = []
    for (const filePath of listSourceFiles(appsRoot)) {
      const text = readFileSync(filePath, 'utf8')
      for (const line of text.split(/\r?\n/)) {
        if (conflictMarkerLine.test(line)) {
          offenders.push(filePath)
          break
        }
      }
    }
    expect(offenders, offenders.join('\n')).toEqual([])
  })
})