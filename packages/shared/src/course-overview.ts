import type { CalculatorSpec } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import type { PageType } from './pages'
import { docToText } from './text'
import type { AiUsage, Calculator, Formula } from './types'

/**
 * A course overview, assembled from the notes without AI: each page's concepts (its headings, with the first sentence
 * under each as a short definition) and the notation of the course's calculators.
 */

type Block = { type?: string; text?: string; attrs?: Record<string, unknown>; content?: Block[] }

export interface PageConcept {
  /** The heading's id. */
  nodeId: string
  text: string
  level: number
  /** The first sentence of the first paragraph under the heading, with inline math as `$…$`; null when there is none. */
  definition: string | null
}

const MAX_DEFINITION = 240

const plain = (n: Block): string =>
  n.type === 'text' ? (n.text ?? '') : (n.content ?? []).map(plain).join('')

/**
 * The first sentence of a text: up to the first ".", "!" or "?" followed by a space and a capital letter, a digit or
 * math (so "e.g. the" and "7.7 km/s" do not end it). A long one is cut at a word, never inside `$…$`.
 */
export function firstSentence(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  const end = /[.!?](?=\s+[\p{Lu}\d$])/u.exec(flat)
  let sentence = end ? flat.slice(0, end.index + 1) : flat
  if (sentence.length > MAX_DEFINITION) {
    let cut = sentence.slice(0, MAX_DEFINITION)
    cut = cut.slice(0, Math.max(cut.lastIndexOf(' '), 1))
    // An odd number of $ means the cut is inside inline math: cut before it.
    if ((cut.match(/(?<!\\)\$/g) ?? []).length % 2) cut = cut.slice(0, cut.lastIndexOf('$')).trimEnd()
    sentence = `${cut}…`
  }
  return sentence
}

/** A page's concepts: each heading with an id, and the first sentence of the first paragraph under it. */
export function pageConcepts(doc: DocJSON | null | undefined): PageConcept[] {
  const blocks = ((doc?.content ?? []) as Block[]).filter(Boolean)
  const concepts: PageConcept[] = []
  blocks.forEach((block, i) => {
    if (block.type !== 'heading' || typeof block.attrs?.id !== 'string') return
    const text = plain(block).trim()
    if (!text) return
    let definition: string | null = null
    for (const next of blocks.slice(i + 1)) {
      if (next.type === 'heading') break
      if (next.type !== 'paragraph') continue
      const sentence = firstSentence(docToText({ type: 'doc', content: [next] } as DocJSON))
      if (sentence) {
        definition = sentence
        break
      }
    }
    concepts.push({ nodeId: block.attrs.id, text, level: Number(block.attrs.level) || 2, definition })
  })
  return concepts
}

/** What the server gives for a course overview; the client adds the originals and calculators it already has. */
export interface CourseOverviewData {
  pages: {
    id: string
    title: string
    type: PageType
    lectureNumber: number | null
    /** With `starred`: whether you starred it as a key concept. */
    concepts: (PageConcept & { starred: boolean })[]
  }[]
  /** The course's formulas, in page order, with your pins. */
  formulas: Formula[]
  /** AI summaries made on request, by `summaryKey`. */
  summaries: Record<string, OverviewSummary>
}

/** What a summary is of: the whole course, or one lecture (null: the pages without a lecture number). */
export type SummaryScope = 'course' | number | null

export const summaryKey = (scope: SummaryScope) =>
  scope === 'course' ? 'course' : `lecture:${scope ?? 'other'}`

/** An AI summary of a course or lecture, kept until asked for again. */
export interface OverviewSummary {
  /** One or two sentences: what it is about. */
  gist: string
  /** The 3–7 points to remember, with inline math as `$…$`. */
  points: string[]
  /** The pages changed since it was made (their titles, headings, first sentences or formulas). */
  outdated: boolean
  createdAt: string
  usage: AiUsage | null
}

/** The most text a summary is made from (about 3,000 tokens). */
export const SUMMARY_SOURCE_LIMIT = 12_000

interface SourcePage {
  id: string
  title: string
  type: PageType
  lectureNumber: number | null
  concepts: PageConcept[]
}
type SourceFormula = Pick<Formula, 'pageId' | 'label' | 'latex' | 'description'>

/**
 * The text a summary is made from, and whose change makes it outdated: the pages' titles, their concepts (headings with
 * first sentences) and formulas. A lecture gives all of its own; the course, lecture by lecture, the main headings and
 * the labelled formulas. Cut at a line to `SUMMARY_SOURCE_LIMIT`; empty when there is no page to summarise.
 */
export function summarySource(pages: SourcePage[], formulas: SourceFormula[], scope: SummaryScope): string {
  const whole = scope === 'course'
  const included = pages.filter((p) => whole || p.lectureNumber === scope)
  const lines: string[] = []
  let lecture: number | null | undefined
  for (const page of included) {
    if (whole && page.lectureNumber !== lecture) {
      lecture = page.lectureNumber
      lines.push(lecture === null ? '## Other pages' : `## Lecture ${lecture}`)
    }
    lines.push(`Page "${page.title}" (${page.type})`)
    for (const c of page.concepts)
      if (!whole || c.level <= 2) lines.push(`- ${c.text}${c.definition ? `: ${c.definition}` : ''}`)
    for (const f of formulas)
      if (f.pageId === page.id && (!whole || f.label))
        lines.push(
          `Formula${f.label ? ` "${f.label}"` : ''}: $${f.latex}$${f.description ? ` (${f.description})` : ''}`,
        )
  }
  let text = ''
  for (const line of lines) {
    if (text.length + line.length + 1 > SUMMARY_SOURCE_LIMIT) break
    text += `${line}\n`
  }
  return text.trimEnd()
}

export interface NotationEntry {
  /** As written in the formulas: an input or output key, or a constant's symbol. */
  symbol: string
  meaning: string
  unit?: string
}

/**
 * The symbols a set of calculators uses, each once, in order: constants (with their symbol, name and unit), then inputs
 * and outputs by their key, label and unit. The first meaning given for a symbol is kept.
 */
export function calculatorNotation(specs: CalculatorSpec[]): NotationEntry[] {
  const seen = new Map<string, NotationEntry>()
  const add = (entry: NotationEntry) => {
    if (!seen.has(entry.symbol)) seen.set(entry.symbol, entry)
  }
  for (const spec of specs) {
    for (const [key, meta] of Object.entries(spec.constantMetadata ?? {}))
      add({ symbol: meta.symbol || key, meaning: meta.name, unit: meta.unit })
  }
  for (const spec of specs) {
    for (const io of [...spec.inputs, ...spec.outputs])
      add({ symbol: io.key, meaning: io.label, unit: io.unit })
  }
  return [...seen.values()]
}

type Usage = {
  lecture: number
  id: string
  title: string
  nodeId?: string
  text: string
  unit?: string
}

interface NotationDifference {
  label: string
  reason: 'definition' | 'meaning' | 'unit' | 'meaningAndUnit'
  uses: Usage[]
}

const clean = (text: string) => text.normalize().trim().replace(/\s+/g, ' ')

/** Compare only numbered lectures. A wording difference is a prompt for review, not a diagnosis. */
export function notationDifferences(
  pages: CourseOverviewData['pages'],
  calculators: Pick<Calculator, 'id' | 'name' | 'lectureNumber' | 'spec'>[],
): NotationDifference[] {
  const symbols = new Map<string, Usage[]>()
  const terms = new Map<string, Usage[]>()
  function add(groups: Map<string, Usage[]>, label: string, use: Usage) {
    const key = clean(label)
    if (!key) return
    const group = groups.get(key)
    if (group) group.push(use)
    else groups.set(key, [use])
  }
  for (const { id, name, lectureNumber, spec } of calculators) {
    if (lectureNumber === null) continue
    for (const entry of calculatorNotation([spec])) {
      add(symbols, entry.symbol, {
        lecture: lectureNumber,
        id,
        title: name,
        text: entry.meaning,
        unit: entry.unit,
      })
    }
  }
  for (const { id, title, lectureNumber, concepts } of pages) {
    if (lectureNumber === null) continue
    for (const c of concepts) {
      if (c.definition?.trim())
        add(terms, c.text, { lecture: lectureNumber, id, title, nodeId: c.nodeId, text: c.definition })
    }
  }
  function differs(uses: Usage[], value: (use: Usage) => string) {
    const values = new Set<string>()
    const lectures = new Set<number>()
    for (const use of uses) {
      const v = clean(value(use))
      if (!v) continue
      values.add(v)
      lectures.add(use.lecture)
    }
    return lectures.size > 1 && values.size > 1
  }
  const results: NotationDifference[] = []
  for (const [label, uses] of symbols) {
    const meaning = differs(uses, (u) => u.text.toLowerCase())
    const unit = differs(uses, (u) => u.unit ?? '')
    if (meaning || unit)
      results.push({ label, uses, reason: meaning ? (unit ? 'meaningAndUnit' : 'meaning') : 'unit' })
  }
  for (const [label, uses] of terms) {
    if (differs(uses, (u) => u.text)) results.push({ label, uses, reason: 'definition' })
  }
  for (const group of results) group.uses.sort((a, b) => a.lecture - b.lecture)
  return results
}
