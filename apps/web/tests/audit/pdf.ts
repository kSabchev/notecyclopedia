/**
 * Minimal one-page PDFs for audits: one with a text layer, and one with only an image, as scanned slides are.
 * Written by hand so no PDF library is needed; offsets in the cross-reference table are computed.
 */
function build(objects: string[]): Buffer {
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'))
    out += `${i + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = Buffer.byteLength(out, 'latin1')
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

const stream = (content: string, dict = '') =>
  `<< /Length ${Buffer.byteLength(content, 'latin1')}${dict} >>\nstream\n${content}\nendstream`

/** A page whose lines can be selected and extracted. */
export function textPdf(lines: string[]): Buffer {
  const content = [
    'BT /F1 20 Tf 72 720 Td 26 TL',
    ...lines.map((l) => `(${l.replace(/[()\\]/g, '\\$&')}) '`),
    'ET',
  ].join('\n')
  return build([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    stream(content),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ])
}

/** A page that is only a picture: no text layer, like a scanned or exported-as-image slide deck. */
export function imageOnlyPdf(): Buffer {
  const w = 8
  const h = 8
  // A grey checkerboard, uncompressed DeviceGray.
  const pixels = Array.from({ length: w * h }, (_, i) => ((i + Math.floor(i / w)) % 2 ? 'ff' : '40')).join('')
  const image = stream(
    `${pixels}>`,
    ` /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /ASCIIHexDecode`,
  )
  return build([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /XObject << /Im1 5 0 R >> >> >>',
    stream('q 468 0 0 600 72 96 cm /Im1 Do Q'),
    image,
  ])
}
