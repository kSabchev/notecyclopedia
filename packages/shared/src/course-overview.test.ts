import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import {
  SUMMARY_SOURCE_LIMIT,
  calculatorNotation,
  firstSentence,
  notationDifferences,
  pageConcepts,
  summaryKey,
  summarySource,
} from './course-overview'
import type { DocJSON } from './types'

const text = (t: string) => ({ type: 'text', text: t })
const p = (...parts: object[]) => ({ type: 'paragraph', content: parts })
const h = (id: string, t: string, level = 2) => ({
  type: 'heading',
  attrs: { id, level },
  content: [text(t)],
})

describe('firstSentence', () => {
  it('ends at a full stop before a capital, a digit or math, not inside numbers or abbreviations', () => {
    expect(firstSentence('The orbit is an ellipse. It has two foci.')).toBe('The orbit is an ellipse.')
    expect(firstSentence('Speed is 7.7 km/s at 300 km. Higher is slower.')).toBe(
      'Speed is 7.7 km/s at 300 km.',
    )
    expect(firstSentence('Use e.g. the vis-viva equation. Then solve.')).toBe(
      'Use e.g. the vis-viva equation.',
    )
    expect(firstSentence('Орбитата е елипса. Тя има два фокуса.')).toBe('Орбитата е елипса.')
    expect(firstSentence('No full stop at all')).toBe('No full stop at all')
  })

  it('cuts a long sentence at a word, never inside inline math', () => {
    const long = `${'word '.repeat(45)}$\\sqrt{\\mu / r}$ and more words to pass the limit of the definition.`
    const cut = firstSentence(long)
    expect(cut.endsWith('…')).toBe(true)
    expect(cut.length).toBeLessThanOrEqual(241)
    expect((cut.match(/\$/g) ?? []).length % 2).toBe(0)
  })
})

describe('pageConcepts', () => {
  it('gives each heading with the first sentence of the first paragraph under it', () => {
    const doc = {
      type: 'doc',
      content: [
        p(text('Intro before any heading.')),
        h('h-ellipse', 'Transfer ellipse'),
        { type: 'formula', attrs: { latex: 'a_t = (r_1 + r_2)/2' } },
        p(
          text('Its semi-major axis is '),
          { type: 'mathInline', attrs: { latex: 'a_t' } },
          text('. More text.'),
        ),
        h('h-empty', 'Burns', 3),
        h('h-phasing', 'Phasing'),
        p(text('The target must lead by the phase angle. Then the burn starts.')),
        { type: 'heading', attrs: { level: 2 }, content: [text('No id')] },
      ],
    } as DocJSON
    expect(pageConcepts(doc)).toEqual([
      {
        nodeId: 'h-ellipse',
        text: 'Transfer ellipse',
        level: 2,
        definition: 'Its semi-major axis is $a_t$.',
      },
      { nodeId: 'h-empty', text: 'Burns', level: 3, definition: null },
      {
        nodeId: 'h-phasing',
        text: 'Phasing',
        level: 2,
        definition: 'The target must lead by the phase angle.',
      },
    ])
    expect(pageConcepts(null)).toEqual([])
  })
})

describe('calculatorNotation', () => {
  it('lists each symbol once: constants by their symbol, then inputs and outputs', () => {
    const a: CalculatorSpec = {
      version: 1,
      name: 'Speed',
      inputs: [{ key: 'r', label: 'Radius', unit: 'km' }],
      constants: { mu: 398600 },
      constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
    }
    const b: CalculatorSpec = {
      version: 1,
      name: 'Period',
      inputs: [{ key: 'r', label: 'Orbit radius', unit: 'km' }],
      outputs: [{ key: 'T', label: 'Period', unit: 's', expr: '2 * pi * r' }],
    }
    expect(calculatorNotation([a, b])).toEqual([
      { symbol: 'μ', meaning: 'Gravitational parameter', unit: 'km³/s²' },
      { symbol: 'r', meaning: 'Radius', unit: 'km' },
      { symbol: 'v', meaning: 'Speed', unit: 'km/s' },
      { symbol: 'T', meaning: 'Period', unit: 's' },
    ])
  })
})

describe('cross-lecture notation', () => {
  const calc = (lectureNumber: number | null, key: string, label: string, unit?: string) => ({
    id: String(lectureNumber),
    name: 'Motion',
    lectureNumber,
    spec: { version: 1 as const, name: 'Motion', inputs: [{ key, label, unit }], outputs: [] },
  })
  it('distinguishes symbol and unit case, ignores absent units, and sorts sources', () => {
    const first = calc(1, 'r', 'Radius', 'm')
    expect(
      notationDifferences(
        [],
        [
          first,
          calc(2, 'R', 'Other', 's'),
          calc(2, 'r', ' radius '),
          calc(null, 'r', 'Length', 'km'),
          calc(1, 't', 'Time', 's'),
        ],
      ),
    ).toEqual([])
    expect(notationDifferences([], [first, calc(1, 'r', 'Distance', 'km')])).toEqual([])
    const [difference] = notationDifferences([], [calc(2, 'r', 'Radius', 'M'), first])
    expect(difference?.reason).toBe('unit')
    expect(difference?.uses.map((u) => u.lecture)).toEqual([1, 2])
    expect(notationDifferences([], [first, calc(2, 'r', 'Distance', 'm')])[0]?.reason).toBe('meaning')
    expect(notationDifferences([], [first, calc(2, 'r', 'Distance', 'km')])[0]?.reason).toBe('meaningAndUnit')
  })
  it('compares repeated headings only when both definitions exist', () => {
    const page = (n: number, definition: string | null) => ({
      id: String(n),
      title: 'Notes',
      type: 'lecture' as const,
      lectureNumber: n,
      concepts: [{ text: 'Period', nodeId: 'p', level: 2, definition, starred: false }],
    })
    const first = page(1, 'One orbit.')
    expect(notationDifferences([first, page(2, null), page(3, 'One  orbit.')], [])).toEqual([])
    expect(notationDifferences([first, page(2, 'One rotation.')], [])[0]?.reason).toBe('definition')
  })
})

describe('summarySource', () => {
  const orbits = {
    id: 'a',
    title: 'Orbits',
    type: 'lecture' as const,
    lectureNumber: 1,
    concepts: [
      { nodeId: 'h1', text: 'Kepler', level: 2, definition: 'Planets move on ellipses.' },
      { nodeId: 'h2', text: 'Detail', level: 3, definition: null },
    ],
  }
  const pages = [
    orbits,
    { id: 'b', title: 'Loose notes', type: 'theory' as const, lectureNumber: null, concepts: [] },
  ]
  const formulas = [
    { pageId: 'a', label: 'Period', latex: 'T = 2\\pi', description: 'one orbit' },
    { pageId: 'a', label: null, latex: 'x = 1', description: null },
  ]

  it('gives a lecture all of its own concepts and formulas', () => {
    expect(summarySource(pages, formulas, 1).split('\n')).toEqual([
      'Page "Orbits" (lecture)',
      '- Kepler: Planets move on ellipses.',
      '- Detail',
      'Formula "Period": $T = 2\\pi$ (one orbit)',
      'Formula: $x = 1$',
    ])
    expect(summarySource(pages, formulas, null)).toBe('Page "Loose notes" (theory)')
    expect(summarySource(pages, formulas, 2)).toBe('')
  })

  it('gives the course its main headings and labelled formulas, by lecture, cut at a line', () => {
    expect(summarySource(pages, formulas, 'course').split('\n')).toEqual([
      '## Lecture 1',
      'Page "Orbits" (lecture)',
      '- Kepler: Planets move on ellipses.',
      'Formula "Period": $T = 2\\pi$ (one orbit)',
      '## Other pages',
      'Page "Loose notes" (theory)',
    ])
    const many = Array.from({ length: 400 }, (_, i) => ({ ...orbits, id: `p${i}`, title: 'x'.repeat(40) }))
    const text = summarySource(many, [], 'course')
    expect(text.length).toBeLessThanOrEqual(SUMMARY_SOURCE_LIMIT)
    expect(text.length).toBeGreaterThan(SUMMARY_SOURCE_LIMIT - 100)
    expect(text.endsWith('.')).toBe(true)
  })

  it('keys a summary by what it is of', () => {
    expect([summaryKey('course'), summaryKey(3), summaryKey(null)]).toEqual([
      'course',
      'lecture:3',
      'lecture:other',
    ])
  })
})
