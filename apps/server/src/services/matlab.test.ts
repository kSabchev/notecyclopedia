import assert from 'node:assert/strict'
import { PassThrough } from 'node:stream'
import { test } from 'node:test'
import { deflateSync } from 'node:zlib'
import { ZipArchive } from 'archiver'
import { liveScriptText, matFileText } from './matlab'

/** A ZIP holding the given files, as a live script is. */
async function zip(files: Record<string, string>): Promise<Buffer> {
  const archive = new ZipArchive()
  const out = new PassThrough()
  const chunks: Buffer[] = []
  out.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise((resolve) => out.on('end', resolve))
  archive.pipe(out)
  for (const [name, body] of Object.entries(files)) archive.append(body, { name })
  await archive.finalize()
  await done
  return Buffer.concat(chunks)
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
const para = (style: string, inner: string) =>
  `<w:p><w:pPr><w:pStyle w:val="${style}"/></w:pPr>${inner}</w:p>`
const run = (text: string) => `<w:r><w:t>${text}</w:t></w:r>`

test('a live script gives its text, equations as $…$ and its code fenced', async () => {
  const document = `<?xml version="1.0" encoding="UTF-8"?><w:document ${W}><w:body>
    ${para('heading', run('Circular orbit'))}
    ${para('text', `${run('The speed is ')}<w:customXml w:element="equation"><w:customXmlPr><w:attr w:name="displayStyle" w:val="false"/></w:customXmlPr>${run('v=\\sqrt{\\mu/r}')}</w:customXml>${run(' for r &gt; 0 &amp; &#956; known.')}`)}
    ${para('code', run('<![CDATA[mu = 398600; r = 7000;]]>'))}
    ${para('code', run('v = sqrt(mu / r)'))}
    ${para('text', run('Done.'))}
    ${para('code', run('disp(v)'))}
  </w:body></w:document>`
  const text = await liveScriptText(
    await zip({ '[Content_Types].xml': '<Types/>', 'matlab/document.xml': document }),
  )
  assert.equal(
    text,
    [
      'Circular orbit',
      'The speed is $v=\\sqrt{\\mu/r}$ for r > 0 & μ known.',
      '```matlab',
      'mu = 398600; r = 7000;',
      'v = sqrt(mu / r)',
      '```',
      'Done.',
      '```matlab',
      'disp(v)',
      '```',
    ].join('\n'),
  )
})

test('a ZIP without a live script document is refused', async () => {
  await assert.rejects(liveScriptText(await zip({ 'word/document.xml': '<x/>' })), /not a MATLAB live script/)
})

// ---------- MAT-files ----------

const u32 = (...values: number[]) => {
  const b = Buffer.alloc(values.length * 4)
  values.forEach((v, i) => b.writeUInt32LE(v >>> 0, i * 4))
  return b
}
const pad8 = (b: Buffer) => Buffer.concat([b, Buffer.alloc((8 - (b.length % 8)) % 8)])
const element = (type: number, data: Buffer) => Buffer.concat([u32(type, data.length), pad8(data)])

/** A level 5 miMATRIX element: class, dimensions and name (no values needed to list it). */
function matrix(name: string, cls: number, dims: number[]) {
  const nameBytes = Buffer.from(name, 'latin1')
  const nameElement =
    nameBytes.length <= 4
      ? Buffer.concat([
          u32((nameBytes.length << 16) | 1),
          pad8(Buffer.concat([nameBytes, Buffer.alloc(4 - nameBytes.length)])).subarray(0, 4),
        ])
      : element(1, nameBytes)
  const body = Buffer.concat([
    element(6, u32(cls, 0)),
    element(5, u32(...dims)),
    nameElement,
    element(9, Buffer.alloc(8)),
  ])
  return element(14, body)
}

function matFile(description: string, ...elements: Buffer[]) {
  const header = Buffer.alloc(128, ' ')
  header.write(description, 0, 'latin1')
  header.fill(0, 116, 124)
  header.writeUInt16LE(0x0100, 124)
  header.write('IM', 126, 'latin1')
  return Buffer.concat([header, ...elements])
}

test('a level 5 MAT-file lists its variables, compressed or not', () => {
  const compressed = (b: Buffer) => {
    const data = deflateSync(b)
    return Buffer.concat([u32(15, data.length), data])
  }
  const file = matFile(
    'MATLAB 5.0 MAT-file, Platform: PCWIN64, Created on: Mon Dec  1 10:00:00 2026',
    matrix('r', 6, [100, 1]),
    compressed(matrix('orbitName', 4, [1, 3])),
    compressed(matrix('elements', 2, [1, 1])),
    // Not a variable, and a damaged compressed one: both skipped.
    element(1, Buffer.from('padding')),
    Buffer.concat([u32(15, 4), Buffer.from('nope')]),
  )
  assert.equal(
    matFileText(file),
    'MATLAB 5.0 MAT-file, Platform: PCWIN64, Created on: Mon Dec  1 10:00:00 2026\n' +
      'Variables: r (100×1 double), orbitName (1×3 char), elements (1×1 struct)',
  )
})

test('a version 7.3 MAT-file gives its header; other files are refused', () => {
  assert.equal(
    matFileText(matFile('MATLAB 7.3 MAT-file, Platform: GLNXA64')),
    'MATLAB 7.3 MAT-file, Platform: GLNXA64',
  )
  assert.equal(
    matFileText(matFile('MATLAB 5.0 MAT-file')),
    'MATLAB 5.0 MAT-file\nNo variables could be read.',
  )
  assert.throws(() => matFileText(Buffer.from('not a mat file')), /not a MATLAB data file/)
})
