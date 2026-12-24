import { calculatorSpecSchema, runCalculator } from '@nc/calc'
import { markdownBlocks } from '@nc/doc'
import {
  type Calculator,
  type CourseOverviewData,
  type Formula,
  type OverviewSummary,
  summaryKey,
} from '@nc/shared'

// Text for Claude from the app's data, and checks on what Claude sends; no server state.

/** The most page text read_page returns at once. */
export const MAX_PAGE_TEXT = 40_000

export const lectureLabel = (n: number | null) => (n === null ? 'no lecture' : `Lecture ${n}`)
export const byLecture = (a: number | null, b: number | null) => (a === null ? 1 : b === null ? -1 : a - b)
export const unit = (u?: string) => (u ? ` ${u}` : '')

export function summaryLines(summary: OverviewSummary | undefined, heading: string): string[] {
  if (!summary) return []
  return [
    `${heading} (AI summary${summary.outdated ? ', out of date: the pages have changed since' : ''}): ${summary.gist}`,
    ...summary.points.map((p) => `  - ${p}`),
  ]
}

/** The overview as text: summaries, then each lecture's concepts and formulas. */
export function overviewText(data: CourseOverviewData, lecture?: number | null): string {
  const lectures = [
    ...new Set([...data.pages.map((p) => p.lectureNumber), ...data.formulas.map((f) => f.lectureNumber)]),
  ]
    .filter((n) => lecture === undefined || n === lecture)
    .sort(byLecture)
  if (!lectures.length)
    return lecture === undefined ? 'This course has no pages yet.' : 'No pages for this lecture.'
  const lines = lecture === undefined ? summaryLines(data.summaries[summaryKey('course')], 'Course') : []
  for (const n of lectures) {
    lines.push('', `## ${lectureLabel(n)}`)
    lines.push(...summaryLines(data.summaries[summaryKey(n)], 'Summary'))
    for (const page of data.pages.filter((p) => p.lectureNumber === n)) {
      lines.push(`Page "${page.title}" (${page.type}, id ${page.id})`)
      for (const c of page.concepts)
        lines.push(
          `${'  '.repeat(Math.max(c.level - 1, 1))}- ${c.text}${c.starred ? ' [key concept]' : ''}${c.definition ? `: ${c.definition}` : ''} (section ${c.nodeId})`,
        )
    }
    const formulas = data.formulas.filter((f) => f.lectureNumber === n)
    if (formulas.length) lines.push('Formulas:', ...formulas.map((f) => `  - ${formulaLine(f)}`))
  }
  return lines.join('\n').trim()
}

export const formulaLine = (f: Formula) =>
  `${f.label ? `${f.label}: ` : ''}$${f.latex}$${f.description ? ` (${f.description})` : ''}${f.pinned ? ' [pinned]' : ''}`

/** A calculator spec from Claude, checked and run with its defaults, or an error it can fix. */
export function checkSpec(spec: unknown) {
  const parsed = calculatorSpecSchema.safeParse(spec)
  if (!parsed.success)
    throw new Error(
      `The spec is not valid: ${parsed.error.issues
        .slice(0, 5)
        .map((i) => `${i.path.join('.') || 'spec'}: ${i.message}`)
        .join('; ')}.`,
    )
  const run = runCalculator(parsed.data, [])
  if (!run.ok) throw new Error(`The calculator does not run with its defaults: ${run.error}`)
  return { checked: parsed.data, run }
}

/** Does a calculator match the words of a query (in its name, description, inputs or outputs)? */
export function calculatorMatches(calc: Calculator, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const { spec } = calc
  const haystack = [
    spec.name,
    spec.description ?? '',
    ...spec.inputs.map((i) => `${i.key} ${i.label}`),
    ...spec.outputs.map((o) => `${o.key} ${o.label}`),
  ]
    .join(' ')
    .toLowerCase()
  return words.some((w) => haystack.includes(w))
}

/** The orbit viewer's address for an orbit, e.g. `/orbit?body=earth&a=26600&e=0.74&i=63.4&raan=0&argp=270&nu=0`. */
export function orbitViewerPath(
  body: string,
  el: Record<string, number>,
  satellite?: { name: string; epoch: Date },
): string {
  const params = new URLSearchParams({ body })
  for (const key of ['a', 'e', 'i', 'raan', 'argp', 'nu']) params.set(key, String(el[key]))
  if (satellite) {
    params.set('name', satellite.name)
    params.set('epoch', satellite.epoch.toISOString())
  }
  return `/orbit?${params}`
}

/** The transfer viewer's address for a Hohmann transfer between two circular orbits. */
export const transferViewerPath = (body: string, r1: number, r2: number) =>
  `/transfer?${new URLSearchParams({ body, r1: String(r1), r2: String(r2) })}`

/** Page content from Markdown with LaTeX, as AI answers are written. */
export const markdownDoc = (markdown: string) => ({ type: 'doc' as const, content: markdownBlocks(markdown) })
