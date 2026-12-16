import { HttpError } from '../http'

/**
 * The pages a user chose, as "20-35, 37-42", "20-" (page 20 to the end), "-10" (up to page 10) or single pages, with
 * commas or semicolons between them. Sorted, without repeats. Blank chooses every page.
 */
export function parsePageRanges(input: string, pageCount: number): number[] {
  const all = Array.from({ length: pageCount }, (_, i) => i + 1)
  if (!input.trim()) return all
  const pages = new Set<number>()
  for (const raw of input.split(/[,;]/)) {
    const item = raw.trim().replace(/[–—]/g, '-')
    if (!item) continue
    const m = /^(\d*)\s*(-?)\s*(\d*)$/.exec(item)
    // Not "-", and without a dash exactly one number ("5 10" is a typo, not page 5).
    if (!m || (!m[1] && !m[3]) || (!m[2] && (!m[1] || m[3])))
      throw new HttpError(400, `“${raw.trim()}” is not a page or a range: write e.g. 20-35, 37-42 or 20-`)
    const from = m[1] ? Number(m[1]) : 1
    const to = m[2] ? (m[3] ? Number(m[3]) : pageCount) : from
    if (from < 1 || to > pageCount)
      throw new HttpError(400, `“${raw.trim()}” is outside the file: it has pages 1 to ${pageCount}`)
    if (from > to) throw new HttpError(400, `“${raw.trim()}” runs backwards: write the first page first`)
    for (let p = from; p <= to; p++) pages.add(p)
  }
  if (!pages.size) return all
  return [...pages].sort((a, b) => a - b)
}

/** Pages as short ranges, "20–35, 37–42": the same choice always reads the same. */
export function formatPageRanges(pages: number[]): string {
  const out: string[] = []
  for (let i = 0; i < pages.length; ) {
    let j = i
    while (j + 1 < pages.length && pages[j + 1] === (pages[j] ?? 0) + 1) j++
    out.push(i === j ? `${pages[i]}` : `${pages[i]}–${pages[j]}`)
    i = j + 1
  }
  return out.join(', ')
}
