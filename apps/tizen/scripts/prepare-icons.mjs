import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, '..', 'mobile', 'assets', 'icon.png')
const target = join(root, 'icon.png')

const sourceBytes = readFileSync(source)
const resized = await sharp(sourceBytes).resize(117, 117).png().toBuffer()
writeFileSync(target, resized)
console.log(`wrote ${target} (117x117)`)