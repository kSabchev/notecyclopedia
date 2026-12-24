import { fileSlug } from '@nc/format'

const line = (text: string) => text.replace(/\s+/g, ' ').trim()
const tex = (value: string) =>
  value.replace(/[\\{}$%&#_^~]/g, (c) => {
    if (c === '\\') return '\\textbackslash{}'
    if (c === '^') return '\\textasciicircum{}'
    if (c === '~') return '\\textasciitilde{}'
    return `\\${c}`
  })

/** Upload time and uploader are not publication metadata. Keep filenames intact for verification. */
export function bibliography(files: { id: string; name: string }[], context: string) {
  const note = line(context)
  const entries = files.map(({ id, name }, index) => {
    const title = line(name)
    const key = fileSlug(title.replace(/[^a-zA-Z0-9]+/g, ' '), 'source', 32)
    return {
      text: `[${index + 1}] ${title} — ${note}`,
      bib: `@misc{${key}-${id.slice(0, 8)},
  title = {{${tex(title)}}},
  note = {${tex(note)}}
}`,
    }
  })
  return {
    text: entries.map((e) => e.text).join('\n'),
    bibtex: `${entries.map((e) => e.bib).join('\n\n')}\n`,
  }
}
