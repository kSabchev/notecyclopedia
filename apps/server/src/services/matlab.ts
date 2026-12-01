import { constants, inflateSync } from 'node:zlib'
import unzipper from 'unzipper'

/** Text for search and article drafts from MATLAB files. `.m` files are plain text and need nothing here. */

/** The most uncompressed bytes read from a live script, so a small upload cannot expand without limit. */
const MAX_EXPANDED = 50 * 1024 * 1024

const XML_ENTITIES: Record<string, string> = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }

/** The text of an XML text node: CDATA as it is, entities decoded. */
function xmlText(raw: string): string {
  const cdata = /^<!\[CDATA\[([\s\S]*)\]\]>$/.exec(raw)
  if (cdata) return cdata[1] ?? ''
  return raw.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name[0] === '#')
      return String.fromCodePoint(
        name[1] === 'x' || name[1] === 'X' ? Number.parseInt(name.slice(2), 16) : Number(name.slice(1)),
      )
    return XML_ENTITIES[name] ?? whole
  })
}

const TEXT_NODE = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g
const texts = (xml: string) => [...xml.matchAll(TEXT_NODE)].map((m) => xmlText(m[1] ?? '')).join('')

/**
 * A live script's text and code (`.mlx`: a ZIP whose `matlab/document.xml` is Word-style XML). Equations become
 * `$…$`, and runs of code paragraphs are fenced as MATLAB code.
 */
export async function liveScriptText(buf: Buffer): Promise<string> {
  const dir = await unzipper.Open.buffer(buf)
  const doc = dir.files.find((f) => f.path === 'matlab/document.xml')
  if (!doc) throw new Error('This is not a MATLAB live script: it has no matlab/document.xml.')
  if (doc.uncompressedSize > MAX_EXPANDED) throw new Error('This live script is too large to read.')
  const xml = (await doc.buffer()).toString('utf8')

  const lines: string[] = []
  let inCode = false
  for (const [, body = ''] of xml.matchAll(/<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g)) {
    const code = /<w:pStyle w:val="code"/.test(body)
    if (code !== inCode) lines.push(code ? '```matlab' : '```')
    inCode = code
    const parts = body.matchAll(
      /<w:customXml\b[^>]*w:element="equation"[^>]*>([\s\S]*?)<\/w:customXml>|<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g,
    )
    lines.push(
      [...parts]
        .map(([, equation, text]) => (equation !== undefined ? `$${texts(equation)}$` : xmlText(text ?? '')))
        .join(''),
    )
  }
  if (inCode) lines.push('```')
  return lines
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

// MAT-file level 5 data types and array classes (MATLAB's "MAT-File Format" reference).
const MI_INT8 = 1
const MI_MATRIX = 14
const MI_COMPRESSED = 15
const CLASSES = [
  '',
  'cell',
  'struct',
  'object',
  'char',
  'sparse',
  'double',
  'single',
  'int8',
  'uint8',
  'int16',
  'uint16',
  'int32',
  'uint32',
  'int64',
  'uint64',
]

interface Tag {
  type: number
  /** Where the data starts, and how many bytes it has. */
  start: number
  size: number
  /** Where the next element starts. */
  next: number
}

type Reader = (buf: Buffer, at: number) => number

/** The tag of the element at `at`: small elements (data in the tag) and padding to 8 bytes included. */
function readTag(buf: Buffer, at: number, u32: Reader): Tag | null {
  if (at + 8 > buf.length) return null
  const first = u32(buf, at)
  if (first >>> 16 !== 0) return { type: first & 0xffff, start: at + 4, size: first >>> 16, next: at + 8 }
  const size = u32(buf, at + 4)
  const start = at + 8
  if (start + size > buf.length) return null
  // Compressed elements are not padded.
  return {
    type: first,
    start,
    size,
    next: first === MI_COMPRESSED ? start + size : start + Math.ceil(size / 8) * 8,
  }
}

/** "name (rows×cols class)" for one miMATRIX element, or null when it cannot be read. */
function describeVariable(buf: Buffer, tag: Tag, u32: Reader, i32: Reader): string | null {
  const flags = readTag(buf, tag.start, u32)
  if (!flags) return null
  const dims = readTag(buf, flags.next, u32)
  if (!dims) return null
  const name = readTag(buf, dims.next, u32)
  if (!name || name.type !== MI_INT8) return null
  const size: number[] = []
  for (let at = dims.start; at + 4 <= dims.start + dims.size; at += 4) size.push(i32(buf, at))
  const cls = CLASSES[u32(buf, flags.start) & 0xff] || 'value'
  return `${buf.toString('latin1', name.start, name.start + name.size)} (${size.join('×')} ${cls})`
}

/**
 * What a MAT-file holds (`.mat`): its header and, for level 5 files, its variables with their sizes and classes.
 * The values are not read. Version 7.3 files (HDF5) give only their header.
 */
export function matFileText(buf: Buffer): string {
  const header = buf.toString('latin1', 0, Math.min(116, buf.length)).replace(/[\0 ]+$/, '')
  if (!header.startsWith('MATLAB')) throw new Error('This is not a MATLAB data file.')
  const lines = [header]
  const big = buf.toString('latin1', 126, 128) === 'MI'
  const u32: Reader = (b, at) => (big ? b.readUInt32BE(at) : b.readUInt32LE(at))
  const i32: Reader = (b, at) => (big ? b.readInt32BE(at) : b.readInt32LE(at))
  if (header.startsWith('MATLAB 5.0')) {
    const variables: string[] = []
    let at = 128
    for (let tag = readTag(buf, at, u32); tag; tag = readTag(buf, at, u32)) {
      at = tag.next
      let data = buf
      let element: Tag | null = tag
      if (tag.type === MI_COMPRESSED) {
        // Only the start is needed (the variable's flags, size and name), so inflate only that.
        try {
          data = inflateSync(buf.subarray(tag.start, tag.start + Math.min(tag.size, 1024)), {
            finishFlush: constants.Z_SYNC_FLUSH,
            maxOutputLength: 4 * 1024 * 1024,
          })
        } catch {
          continue
        }
        element =
          data.length >= 8 && u32(data, 0) === MI_MATRIX
            ? { type: MI_MATRIX, start: 8, size: 0, next: 0 }
            : null
      }
      if (element?.type !== MI_MATRIX) continue
      const variable = describeVariable(data, element, u32, i32)
      if (variable) variables.push(variable)
    }
    lines.push(variables.length ? `Variables: ${variables.join(', ')}` : 'No variables could be read.')
  }
  return lines.join('\n')
}
