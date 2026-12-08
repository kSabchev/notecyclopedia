// Packs each Claude skill in /skills into its own zip (the skill's folder with its files), to upload in Claude Desktop
// under Settings → Capabilities → Skills. Run with `pnpm skills:pack`; the zips go to dist/skills.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'

const root = path.resolve(import.meta.dirname, '..')
const source = path.join(root, 'skills')
const out = path.join(root, 'dist', 'skills')
mkdirSync(out, { recursive: true })

/** A zip archive of the given files, deflated, with no external tools. */
function zip(files) {
  const local = []
  const central = []
  let offset = 0
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8')
    const packed = deflateRawSync(data)
    const crc = crc32(data)
    const header = Buffer.alloc(30)
    header.writeUInt32LE(0x04034b50, 0)
    header.writeUInt16LE(20, 4) // version needed
    header.writeUInt16LE(0x0800, 6) // UTF-8 names
    header.writeUInt16LE(8, 8) // deflate
    header.writeUInt32LE(0, 10) // time and date: none
    header.writeUInt32LE(crc, 14)
    header.writeUInt32LE(packed.length, 18)
    header.writeUInt32LE(data.length, 22)
    header.writeUInt16LE(nameBytes.length, 26)
    header.writeUInt16LE(0, 28)
    local.push(header, nameBytes, packed)

    const entry = Buffer.alloc(46)
    entry.writeUInt32LE(0x02014b50, 0)
    entry.writeUInt16LE(20, 4) // version made by
    entry.writeUInt16LE(20, 6)
    entry.writeUInt16LE(0x0800, 8)
    entry.writeUInt16LE(8, 10)
    entry.writeUInt32LE(0, 12)
    entry.writeUInt32LE(crc, 16)
    entry.writeUInt32LE(packed.length, 20)
    entry.writeUInt32LE(data.length, 24)
    entry.writeUInt16LE(nameBytes.length, 28)
    entry.writeUInt32LE(offset, 42)
    central.push(entry, nameBytes)
    offset += header.length + nameBytes.length + packed.length
  }
  const directory = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(directory.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, directory, end])
}

for (const skill of readdirSync(source, { withFileTypes: true }).filter((d) => d.isDirectory())) {
  const dir = path.join(source, skill.name)
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => {
      const full = path.join(f.parentPath, f.name)
      return {
        name: `${skill.name}/${path.relative(dir, full).split(path.sep).join('/')}`,
        data: readFileSync(full),
      }
    })
  const target = path.join(out, `${skill.name}.zip`)
  writeFileSync(target, zip(files))
  console.log(`${path.relative(root, target)} (${files.map((f) => f.name).join(', ')})`)
}
