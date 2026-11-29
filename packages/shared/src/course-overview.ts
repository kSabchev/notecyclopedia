import type { CalculatorSpec } from './calculator'
import { docToText } from './doc'
import type { PageType } from './pages'
import type { DocJSON, Formula } from './types'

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
