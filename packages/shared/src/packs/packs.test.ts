import { ORBIT_VALUES, parseTle } from '@nc/orbit'
import { describe, expect, it } from 'vitest'
import { BUILT_IN_CONSTANTS } from '../constants'
import { ORBIT_CALCULATOR } from './astrodynamics/calculators'
import { orbitalElementsSchema } from './astrodynamics/widgets'
import { SUBJECT_PACKS } from './index'
import { PACK_RUNTIMES, PACK_TOOLS, PACK_WIDGET_SCHEMAS } from './runtime'

describe('subject packs', () => {
  it('come in two parts that list the same packs and the same blocks', () => {
    expect(PACK_RUNTIMES.map((p) => p.id)).toEqual(SUBJECT_PACKS.map((p) => p.id))
    const kinds = SUBJECT_PACKS.flatMap((p) => p.widgets.map((w) => w.kind))
    expect(PACK_WIDGET_SCHEMAS.map((s) => s.shape.kind.value)).toEqual(kinds)
    // The general blocks' names are taken.
    expect(new Set([...kinds, 'calculator', 'plot']).size).toBe(kinds.length + 2)
  })

  it('do not repeat a constant, a link or a tool of another', () => {
    for (const names of [
      BUILT_IN_CONSTANTS.map((c) => c.key),
      SUBJECT_PACKS.flatMap((p) => p.links.map((l) => l.key)),
      PACK_TOOLS.map((t) => t.name),
    ])
      expect(new Set(names).size).toBe(names.length)
  })

  it('answer a tool call that makes no sense with what is wrong, for Claude to retry', () => {
    for (const tool of PACK_TOOLS)
      for (const input of [undefined, null, {}, 'orbit']) {
        const result = tool.run(input)
        expect(result.isError, tool.name).toBe(true)
        expect(result.widget).toBeUndefined()
        expect(result.content).toMatch(/^Invalid /)
      }
  })
})

describe('astrodynamics', () => {
  it('shows orbit values with the units and decimals of the Elliptical orbit calculator', () => {
    expect(ORBIT_VALUES).toEqual(
      Object.fromEntries(
        ORBIT_CALCULATOR.outputs.map((o) => [o.key, { unit: o.unit, precision: o.precision }]),
      ),
    )
  })

  it('can show the orbit of a TLE as a block', () => {
    const iss = parseTle(
      [
        '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
        '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
      ].join('\n'),
    )
    expect(iss.ok && orbitalElementsSchema.safeParse(iss.tle.elements).success).toBe(true)
  })
})
