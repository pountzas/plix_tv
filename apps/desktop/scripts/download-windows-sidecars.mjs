import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { createWriteStream, realpathSync } from 'node:fs'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { unpackPayload } from './download-mac-sidecars.mjs'

const execFileAsync = promisify(execFile)

export const WINDOWS_SIDECAR_NAMES = ['ffmpeg', 'ffprobe', 'mpv']
const WINDOWS_TARGET_TRIPLE = 'x86_64-pc-windows-msvc'
export const FFMPEG_ROOT = 'ffmpeg-N-129944-ge061d2c014-win64-lgpl'

// Pinned archives. sha256 is the archive bytes. Unpack runs after the hash matches.
export const WINDOWS_SIDECAR_ARCHIVES = {
  ffmpeg: {
    url: 'https://github.com/pountzas/plix_tv/releases/download/sidecars-windows-ffmpeg-N-129944/ffmpeg-N-129944-ge061d2c014-win64-lgpl.zip',
    sha256: 'a8781eb5108791f596b086d2f8a7a0fb3fee176952f64d64b383c4bd72c8f1c4',
    members: {
      ffmpeg: {
        unpack: [{ format: 'zip', entry: `${FFMPEG_ROOT}/bin/ffmpeg.exe` }],
        exeSha256: 'b11c175da7d8e03f73b6fab8a2f346417ea2eed8bc01f690300b576302832e20',
      },
      ffprobe: {
        unpack: [{ format: 'zip', entry: `${FFMPEG_ROOT}/bin/ffprobe.exe` }],
        exeSha256: 'ef3a552654b5341dd843989cd61599e4aa7a1981e1545f988a42a1f767d43868',
      },
    },
  },
  mpv: {
    url: 'https://github.com/shinchiro/mpv-winbuild-cmake/releases/download/20261111/mpv-x86_64-20261111-git-bcde6b93cc.7z',
    sha256: 'f259b5fd4b5c395617c948a4fadcdf55bba1c5282fb7c13e88626b3f71072baf',
    members: {
      mpv: {
        unpack: [{ format: '7z', entry: 'mpv.exe' }],
        exeSha256: '3ea89fe7a4284b25dff3c72e1bde83e27324c90cfc4a074fe679293d19ee7c85',
      },
    },
  },
}

function sidecarFileName(name) {
  return `${name}-${WINDOWS_TARGET_TRIPLE}.exe`
}

function sidecarEnvStem(name) {
  return `${name}-${WINDOWS_TARGET_TRIPLE}`.replaceAll('-', '_').toUpperCase()
}

function assertSafeEntry(entry) {
  const normalized = entry.replaceAll('\\', '/')
  if (normalized.startsWith('/') || normalized.split('/').includes('..')) {
    throw new Error(`unsafe archive entry: ${entry}`)
  }
}

function parseUnpack(value) {
  return value.split(/\s+/).filter(Boolean).map((token) => {
    const index = token.indexOf(':')
    if (index <= 0 || index === token.length - 1) {
      throw new Error(`bad unpack step: ${token}`)
    }
    const format = token.slice(0, index)
    const entry = token.slice(index + 1)
    if (format !== 'zip' && format !== '7z') {
      throw new Error(`unsupported archive format: ${format}`)
    }
    assertSafeEntry(entry)
    return { format, entry }
  })
}

export function archiveEnvStem(archiveId) {
  return archiveId.toUpperCase()
}

export function archiveSourceFor(archiveId, env = process.env) {
  const fallback = WINDOWS_SIDECAR_ARCHIVES[archiveId]
  const stem = archiveEnvStem(archiveId)
  const urlOverride = env[`PLIX_URL_WINDOWS_${stem}_ARCHIVE`]
  const shaOverride = env[`PLIX_SHA256_WINDOWS_${stem}_ARCHIVE`]?.trim().toLowerCase()
  return {
    url: urlOverride || fallback?.url,
    sha256: shaOverride || fallback?.sha256,
    members: fallback?.members ?? {},
  }
}

export function memberSourceFor(archiveId, member, env = process.env) {
  const archive = archiveSourceFor(archiveId, env)
  const fallback = archive.members[member]
  const fileStem = sidecarEnvStem(member)
  const unpackOverride = env[`PLIX_UNPACK_${fileStem}`]
  const exeShaOverride = env[`PLIX_EXE_SHA256_${fileStem}`]?.trim().toLowerCase()
  let unpack = fallback?.unpack ?? []
  if (unpackOverride) unpack = parseUnpack(unpackOverride)
  return {
    unpack,
    exeSha256: exeShaOverride || fallback?.exeSha256,
    archiveUrl: archive.url,
    archiveSha256: archive.sha256,
  }
}

function archiveSourceLine(archiveId) {
  const source = archiveSourceFor(archiveId)
  const parts = [archiveId, source.url, source.sha256]
  for (const [member] of Object.entries(source.members)) {
    const detail = memberSourceFor(archiveId, member)
    parts.push(
      `${member}:${detail.unpack.map((step) => `${step.format}:${step.entry}`).join(' ')} exe:${detail.exeSha256}`,
    )
  }
  return parts.join(' ')
}

async function resolve7z() {
  const candidates =
    process.platform === 'win32'
      ? [process.env.PLIX_7Z_PATH, 'C:\\Program Files\\7-Zip\\7z.exe', '7z'].filter(Boolean)
      : ['7z', '7za', '7zr']
  let lastError
  for (const candidate of candidates) {
    try {
      await execFileAsync(candidate, ['--help'], { windowsHide: true })
      return candidate
    } catch (error) {
      lastError = error
    }
  }
  throw new Error(
    `7-Zip is required to unpack mpv (install 7-Zip or p7zip). ${lastError instanceof Error ? lastError.message : ''}`,
  )
}

async function extract7zEntry(archivePath, entry) {
  assertSafeEntry(entry)
  const work = await mkdtemp(join(tmpdir(), 'plix-7z-'))
  try {
    const seven = await resolve7z()
    const outDir = join(work, 'out')
    await mkdir(outDir, { recursive: true })
    await execFileAsync(seven, ['e', '-y', `-o${outDir}`, archivePath, entry], { windowsHide: true })
    const target = join(outDir, basename(entry))
    return await readFile(target)
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

export function unpackWindowsMember(archiveBytes, steps) {
  let current = archiveBytes
  for (const step of steps) {
    if (step.format === 'zip') current = unpackPayload(current, [step])
    else if (step.format === '7z') throw new Error('7z unpack requires an on-disk archive path')
    else throw new Error(`unsupported archive format: ${step.format}`)
  }
  return current
}

async function unpackMemberFromFile(archivePath, steps) {
  for (const step of steps) {
    if (step.format === '7z') return extract7zEntry(archivePath, step.entry)
  }
  const archive = await readFile(archivePath)
  return unpackWindowsMember(archive, steps)
}

function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

const SIDECAR_MIRROR_README = 'apps/desktop/src-tauri/binaries/README.md'

async function downloadArchive(url, expectedSha256, partialPath, archiveId) {
  const response = await fetch(url)
  if (!response.ok || !response.body) {
    throw new Error(
      `${archiveId} archive download failed (HTTP ${response.status}): ${url}. The pinned archive may have been removed; see ${SIDECAR_MIRROR_README}.`,
    )
  }
  const hash = createHash('sha256')
  await pipeline(
    Readable.fromWeb(response.body),
    async function* (incoming) {
      for await (const chunk of incoming) {
        hash.update(chunk)
        yield chunk
      }
    },
    createWriteStream(partialPath),
  )
  const actual = hash.digest('hex')
  if (actual !== expectedSha256) {
    await rm(partialPath, { force: true })
    throw new Error(`archive sha256 mismatch: expected ${expectedSha256}, got ${actual}`)
  }
}

function parseArgs(argv) {
  let print = false
  let printSources = false
  let fromDir
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--print') {
      print = true
      continue
    }
    if (arg === '--print-sources') {
      printSources = true
      continue
    }
    if (arg === '--from') {
      const next = argv[i + 1]
      if (!next) {
        console.error('missing directory after --from')
        process.exit(1)
      }
      fromDir = next
      i++
      continue
    }
    positional.push(arg)
  }
  return { print, printSources, fromDir, dest: positional[0] ?? 'src-tauri/binaries' }
}

async function stageFromArchives(dest) {
  await mkdir(dest, { recursive: true })
  for (const archiveId of Object.keys(WINDOWS_SIDECAR_ARCHIVES)) {
    const source = archiveSourceFor(archiveId)
    if (!source.url || !source.sha256) {
      if (!source.url) console.error(`missing PLIX_URL_WINDOWS_${archiveEnvStem(archiveId)}_ARCHIVE`)
      if (!source.sha256) console.error(`missing PLIX_SHA256_WINDOWS_${archiveEnvStem(archiveId)}_ARCHIVE`)
      process.exitCode = 1
      continue
    }
    const partial = join(dest, `${archiveId}.archive.part`)
    await downloadArchive(source.url, source.sha256, partial, archiveId)
    try {
      const ready = []
      for (const member of Object.keys(source.members)) {
        const memberSource = memberSourceFor(archiveId, member)
        const file = join(dest, sidecarFileName(member))
        if (!memberSource.unpack.length || !memberSource.exeSha256) {
          throw new Error(`missing unpack or exe sha256 for ${member}`)
        }
        const payload = await unpackMemberFromFile(partial, memberSource.unpack)
        const exeSha = sha256Hex(payload)
        if (exeSha !== memberSource.exeSha256) {
          throw new Error(
            `${member} exe sha256 mismatch: expected ${memberSource.exeSha256}, got ${exeSha}`,
          )
        }
        ready.push({ file, payload })
      }
      for (const { file, payload } of ready) {
        await writeFile(file, payload)
        console.log(file)
      }
    } finally {
      await rm(partial, { force: true })
    }
  }
}

async function main() {
  const { print, printSources, fromDir, dest } = parseArgs(process.argv.slice(2))

  if (printSources) {
    for (const archiveId of Object.keys(WINDOWS_SIDECAR_ARCHIVES)) {
      console.log(archiveSourceLine(archiveId))
    }
    return
  }

  if (print) {
    for (const name of WINDOWS_SIDECAR_NAMES) {
      console.log(join(dest, sidecarFileName(name)))
    }
    return
  }

  if (fromDir) {
    await mkdir(dest, { recursive: true })
    for (const name of WINDOWS_SIDECAR_NAMES) {
      const source = join(fromDir, `${name}.exe`)
      const file = join(dest, sidecarFileName(name))
      try {
        await copyFile(source, file)
      } catch {
        console.error(`missing ${source} for ${file}`)
        process.exitCode = 1
        continue
      }
      console.log(file)
    }
    return
  }

  await stageFromArchives(dest)
}

function invokedAsCli() {
  const entry = process.argv[1]
  if (!entry) return false
  try {
    const self = realpathSync(fileURLToPath(import.meta.url))
    const invoked = realpathSync(entry)
    return process.platform === 'win32' ? self.toLowerCase() === invoked.toLowerCase() : self === invoked
  } catch {
    return false
  }
}

if (invokedAsCli()) {
  await main()
}