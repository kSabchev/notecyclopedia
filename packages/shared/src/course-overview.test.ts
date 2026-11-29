import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import { calculatorNotation, firstSentence, pageConcepts } from './course-overview'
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
