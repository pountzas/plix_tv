import { createHash } from 'node:crypto'
import { createWriteStream, realpathSync } from 'node:fs'
import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { gunzipSync, inflateRawSync } from 'node:zlib'

export const MAC_SIDECAR_FILES = [
  'ffmpeg-aarch64-apple-darwin',
  'ffmpeg-x86_64-apple-darwin',
  'ffprobe-aarch64-apple-darwin',
  'ffprobe-x86_64-apple-darwin',
  'mpv-aarch64-apple-darwin',
  'mpv-x86_64-apple-darwin',
]

// Pinned payloads. sha256 is the archive bytes. unpack is applied after the hash matches.
export const MAC_SIDECAR_DEFAULTS = {
  'ffmpeg-aarch64-apple-darwin': {
    url: 'https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffmpeg.zip',
    sha256: 'c8ed4c4e6978a03c485edbfe4e0a5dc2380f8a30bba5150531b31b094492d924',
    unpack: [{ format: 'zip', entry: 'ffmpeg' }],
  },
  'ffmpeg-x86_64-apple-darwin': {
    url: 'https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffmpeg.zip',
    sha256: '7c6b4125b191cbf773832dc51f424cf2b6bb7da43007d1e066f95909e47cacd4',
    unpack: [{ format: 'zip', entry: 'ffmpeg' }],
  },
  'ffprobe-aarch64-apple-darwin': {
    url: 'https://ffmpeg.martin-riedl.de/download/macos/arm64/1789931890_9.0.2/ffprobe.zip',
    sha256: 'fcbe839537485eaee7a7a8bc5cbc0f90d53617e80943e8a5b2e31cb851197ea6',
    unpack: [{ format: 'zip', entry: 'ffprobe' }],
  },
  'ffprobe-x86_64-apple-darwin': {
    url: 'https://ffmpeg.martin-riedl.de/download/macos/amd64/1789931006_9.0.2/ffprobe.zip',
    sha256: '2322438ed2f6319a691291b247d09c69dcaa3a982460d1f269a7e1af335cfdfd',
    unpack: [{ format: 'zip', entry: 'ffprobe' }],
  },
  'mpv-aarch64-apple-darwin': {
    url: 'https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-arm.zip',
    sha256: 'be1b8d2445e6880860869c080b8710dee189721f1fa4689840db6a2c10d7be69',
    unpack: [
      { format: 'zip', entry: 'mpv.tar.gz' },
      { format: 'tar.gz', entry: 'mpv.app/Contents/MacOS/mpv' },
    ],
    libPrefix: 'mpv.app/Contents/MacOS/lib/',
  },
  'mpv-x86_64-apple-darwin': {
    url: 'https://github.com/mpv-player/mpv/releases/download/v0.42.0/mpv-v0.42.0-macos-15-intel.zip',
    sha256: '2d2f34350ff844b6014c35f21ca142937275e19c0c673150a8564fcd2f3bfa14',
    unpack: [
      { format: 'zip', entry: 'mpv.tar.gz' },
      { format: 'tar.gz', entry: 'mpv.app/Contents/MacOS/mpv' },
    ],
    libPrefix: 'mpv.app/Contents/MacOS/lib/',
  },
}

function envStem(name) {
  return name.replaceAll('-', '_').toUpperCase()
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
    if (format !== 'zip' && format !== 'tar.gz') {
      throw new Error(`unsupported archive format: ${format}`)
    }
    assertSafeEntry(entry)
    return { format, entry }
  })
}

export function sourceFor(name, env = process.env) {
  const stem = envStem(name)
  const fallback = MAC_SIDECAR_DEFAULTS[name]
  const urlOverride = env[`PLIX_URL_${stem}`]
  const shaOverride = env[`PLIX_SHA256_${stem}`]?.trim().toLowerCase()
  const unpackOverride = env[`PLIX_UNPACK_${stem}`]
  const libOverride = env[`PLIX_LIB_PREFIX_${stem}`]
  let unpack = fallback?.unpack ?? []
  if (unpackOverride) unpack = parseUnpack(unpackOverride)
  else if (urlOverride) unpack = []
  let libPrefix = fallback?.libPrefix
  if (libOverride) libPrefix = libOverride
  else if (urlOverride) libPrefix = undefined
  if (libPrefix) assertSafeEntry(libPrefix)
  return {
    url: urlOverride || fallback?.url,
    sha256: shaOverride || fallback?.sha256,
    unpack,
    libPrefix,
  }
}

function hostDarwinTriple() {
  if (process.platform !== 'darwin') return undefined
  if (process.arch === 'arm64') return 'aarch64-apple-darwin'
  if (process.arch === 'x64') return 'x86_64-apple-darwin'
  return undefined
}

function sidecarTriple(name) {
  const index = name.indexOf('-')
  return index === -1 ? name : name.slice(index + 1)
}

function tarGzBytes(bytes, steps) {
  let current = bytes
  for (const step of steps) {
    if (step.format === 'tar.gz') return current
    if (step.format === 'zip') current = extractZipEntry(current, step.entry)
    else throw new Error(`unsupported archive format: ${step.format}`)
  }
  return undefined
}

function relativeLibPath(name, prefix) {
  const normalized = normalizeEntry(name)
  const root = normalizeEntry(prefix).replace(/\/$/, '')
  const lead = `${root}/`
  if (!normalized.startsWith(lead)) return undefined
  const relative = normalized.slice(lead.length)
  if (!relative || relative.split('/').includes('..')) return undefined
  if (relative.split('/').some((part) => part.startsWith('._'))) return undefined
  return relative
}

function normalizeEntry(name) {
  return name.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, '')
}

function findZipEocd(buffer) {
  const min = Math.max(0, buffer.length - 22 - 0xffff)
  for (let offset = buffer.length - 22; offset >= min; offset--) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) return offset
  }
  throw new Error('zip end of central directory not found')
}

function extractZipEntry(buffer, entry) {
  const eocd = findZipEocd(buffer)
  const centralOffset = buffer.readUInt32LE(eocd + 16)
  if (centralOffset === 0xffffffff) {
    throw new Error('zip64 archives are not supported')
  }
  const centralEnd = centralOffset + buffer.readUInt32LE(eocd + 12)
  let offset = centralOffset
  let found
  while (offset < centralEnd) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('bad zip central directory')
    }
    const method = buffer.readUInt16LE(offset + 10)
    const compSize = buffer.readUInt32LE(offset + 20)
    const nameLen = buffer.readUInt16LE(offset + 28)
    const extraLen = buffer.readUInt16LE(offset + 30)
    const commentLen = buffer.readUInt16LE(offset + 32)
    const localOffset = buffer.readUInt32LE(offset + 42)
    const name = buffer.subarray(offset + 46, offset + 46 + nameLen).toString('utf8')
    if (normalizeEntry(name) === normalizeEntry(entry)) {
      found = { method, compSize, localOffset }
      break
    }
    offset += 46 + nameLen + extraLen + commentLen
  }
  if (!found) throw new Error(`zip entry not found: ${entry}`)
  const nameLen = buffer.readUInt16LE(found.localOffset + 26)
  const extraLen = buffer.readUInt16LE(found.localOffset + 28)
  const start = found.localOffset + 30 + nameLen + extraLen
  const data = buffer.subarray(start, start + found.compSize)
  if (found.method === 0) return Buffer.from(data)
  if (found.method === 8) return inflateRawSync(data)
  throw new Error(`unsupported zip method: ${found.method}`)
}

function extractTarGzEntry(buffer, entry) {
  const tar = gunzipSync(buffer)
  const wanted = normalizeEntry(entry)
  let offset = 0
  let pendingName
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const nameField = header.subarray(0, 100).toString('utf8').replaceAll('\0', '')
    const prefix = header.subarray(345, 500).toString('utf8').replaceAll('\0', '')
    const headerName = pendingName ?? (prefix ? `${prefix}/${nameField}` : nameField)
    pendingName = undefined
    const size = parseInt(header.subarray(124, 136).toString('utf8').replaceAll('\0', '').trim(), 8) || 0
    const type = String.fromCharCode(header[156])
    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (type === 'L') {
      pendingName = tar.subarray(dataStart, dataEnd).toString('utf8').replaceAll('\0', '')
    } else if (type === 'x') {
      const text = tar.subarray(dataStart, dataEnd).toString('utf8')
      const match = text.match(/(?:^|\n)\d+ path=([^\n]+)/)
      if (match) pendingName = match[1]
    } else if ((type === '0' || type === '\0') && normalizeEntry(headerName) === wanted) {
      return Buffer.from(tar.subarray(dataStart, dataEnd))
    }
    offset = dataEnd + (size % 512 === 0 ? 0 : 512 - (size % 512))
  }
  throw new Error(`tar entry not found: ${entry}`)
}

function listTarGzFiles(buffer, prefix) {
  const tar = gunzipSync(buffer)
  const files = []
  let offset = 0
  let pendingName
  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512)
    if (header.every((byte) => byte === 0)) break
    const nameField = header.subarray(0, 100).toString('utf8').replaceAll('\0', '')
    const prefixField = header.subarray(345, 500).toString('utf8').replaceAll('\0', '')
    const headerName = pendingName ?? (prefixField ? `${prefixField}/${nameField}` : nameField)
    pendingName = undefined
    const size = parseInt(header.subarray(124, 136).toString('utf8').replaceAll('\0', '').trim(), 8) || 0
    const type = String.fromCharCode(header[156])
    const dataStart = offset + 512
    const dataEnd = dataStart + size
    if (type === 'L') {
      pendingName = tar.subarray(dataStart, dataEnd).toString('utf8').replaceAll('\0', '')
    } else if (type === 'x') {
      const text = tar.subarray(dataStart, dataEnd).toString('utf8')
      const match = text.match(/(?:^|\n)\d+ path=([^\n]+)/)
      if (match) pendingName = match[1]
    } else if (type === '0' || type === '\0') {
      const relative = relativeLibPath(headerName, prefix)
      if (relative) files.push([relative, Buffer.from(tar.subarray(dataStart, dataEnd))])
    }
    offset = dataEnd + (size % 512 === 0 ? 0 : 512 - (size % 512))
  }
  return files
}

async function extractLibTree(archive, steps, prefix, dest, triple) {
  const tarGz = tarGzBytes(archive, steps)
  if (!tarGz) throw new Error(`no tar.gz step for libs under ${prefix}`)
  const files = listTarGzFiles(tarGz, prefix)
  const dirs = [join(dest, `lib-${triple}`)]
  if (hostDarwinTriple() === triple) dirs.push(join(dest, 'lib'))
  for (const dir of dirs) {
    for (const [relative, bytes] of files) {
      const file = join(dir, relative)
      await mkdir(dirname(file), { recursive: true })
      await writeFile(file, bytes)
    }
  }
}

export function unpackPayload(bytes, steps) {
  let current = bytes
  for (const step of steps) {
    if (step.format === 'zip') current = extractZipEntry(current, step.entry)
    else if (step.format === 'tar.gz') current = extractTarGzEntry(current, step.entry)
    else throw new Error(`unsupported archive format: ${step.format}`)
  }
  return current
}

function sourceLine(name) {
  const source = sourceFor(name)
  const parts = [name, source.url, source.sha256]
  if (source.unpack.length > 0) {
    parts.push(source.unpack.map((step) => `${step.format}:${step.entry}`).join(' '))
  }
  if (source.libPrefix) parts.push(`lib:${source.libPrefix}`)
  return parts.join(' ')
}

async function main() {
  const printSources = process.argv.includes('--print-sources')
  const print = process.argv.includes('--print')
  const dest =
    process.argv.slice(2).find((arg) => arg !== '--print' && arg !== '--print-sources') ??
    'src-tauri/binaries'

  if (printSources) {
    for (const name of MAC_SIDECAR_FILES) {
      console.log(sourceLine(name))
    }
    return
  }
  if (print) {
    for (const name of MAC_SIDECAR_FILES) {
      console.log(join(dest, name))
    }
    return
  }

  await mkdir(dest, { recursive: true })
  for (const name of MAC_SIDECAR_FILES) {
    const source = sourceFor(name)
    const stem = envStem(name)
    const file = join(dest, name)
    if (!source.url || !source.sha256) {
      if (!source.url) console.error(`missing PLIX_URL_${stem} for ${file}`)
      if (!source.sha256) console.error(`missing PLIX_SHA256_${stem} for ${file}`)
      process.exitCode = 1
      continue
    }
    const response = await fetch(source.url)
    if (!response.ok || !response.body) {
      throw new Error(`download ${name} failed: ${response.status}`)
    }
    const partial = `${file}.part`
    const hash = createHash('sha256')
    await pipeline(
      Readable.fromWeb(response.body),
      async function* (incoming) {
        for await (const chunk of incoming) {
          hash.update(chunk)
          yield chunk
        }
      },
      createWriteStream(partial),
    )
    const actual = hash.digest('hex')
    if (actual !== source.sha256) {
      await rm(partial, { force: true })
      throw new Error(`${name} sha256 mismatch: expected ${source.sha256}, got ${actual}`)
    }
    try {
      if (source.unpack.length > 0) {
        const archive = await readFile(partial)
        const payload = unpackPayload(archive, source.unpack)
        await writeFile(file, payload, { mode: 0o755 })
        if (source.libPrefix) {
          await extractLibTree(archive, source.unpack, source.libPrefix, dest, sidecarTriple(name))
        }
        await rm(partial, { force: true })
      } else {
        await rename(partial, file)
      }
      await chmod(file, 0o755)
    } catch (error) {
      await rm(partial, { force: true })
      throw error
    }
    console.log(file)
  }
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
