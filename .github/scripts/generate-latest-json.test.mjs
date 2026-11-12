import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const script = fileURLToPath(new URL('./generate-latest-json.mjs', import.meta.url))

test('generate-latest-json writes the desktop tag version and nsis signature', () => {
  const dir = mkdtempSync(join(process.env.TEMP || tmpdir(), 'plix-latest-'))
  try {
    writeFileSync(join(dir, 'Plix.TV-setup.exe.sig'), 'sig-body\n')
    const result = spawnSync(process.execPath, [script], {
      cwd: dir,
      encoding: 'utf8',
      env: {
        ...process.env,
        RELEASE_TAG: 'desktop-v1.2.3',
        GITHUB_REPOSITORY: 'pountzas/plix_tv',
        WINDOWS_INSTALLER: join(dir, 'Plix TV-setup.exe'),
        WINDOWS_SIG: join(dir, 'Plix.TV-setup.exe.sig'),
        RELEASE_NOTES: 'notes',
      },
    })
    assert.equal(result.status, 0, result.stderr)
    const latest = JSON.parse(readFileSync(join(dir, 'latest.json'), 'utf8'))
    assert.equal(latest.version, '1.2.3')
    assert.equal(latest.notes, 'notes')
    assert.equal(latest.platforms['windows-x86_64'].signature, 'sig-body')
    assert.equal(latest.platforms['windows-x86_64-nsis'].signature, 'sig-body')
    assert.match(
      latest.platforms['windows-x86_64'].url,
      /^https:\/\/github\.com\/pountzas\/plix_tv\/releases\/download\/desktop-v1\.2\.3\/Plix\.TV-setup\.exe$/,
    )
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
