import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import {
  checkAnswers,
  nextPracticeSeed,
  parseQuantity,
  practiceOutcome,
  stepNeeds,
} from './calculator-guided'
import { type PracticeProblem, practiceProblem } from './calculator-practice'
import { HOHMANN_CALCULATOR } from './orbit'

/** By hand: t = 120 / 8 = 15 s, a = 8 / 15 = 0.5333 m/s², F = 3 · 0.5333 = 1.6 N; left = 8.1 − 8 = 0.1 m/s. */
const spec: CalculatorSpec = {
  version: 1,
  name: 'Braking',
  inputs: [
    { key: 'd', label: 'Distance', unit: 'm', default: 120 },
    { key: 'v', label: 'Speed', unit: 'm/s', default: 8 },
  ],
  constants: { m: 3, limit: 8.1 },
  constantMetadata: { m: { name: 'Mass', symbol: 'm', unit: 'kg' } },
  outputs: [
    { key: 't', label: 'Time', unit: 's', expr: 'd / v' },
    { key: 'a', label: 'Deceleration', unit: 'm/s²', expr: 'v / t' },
    { key: 'F', label: 'Force', unit: 'N', expr: 'm * a', thousandHigh: 'Is the mass in grams?' },
    { key: 'left', label: 'Speed left', unit: 'm/s', expr: 'limit - d / t' },
  ],
}
const problem: PracticeProblem = {
  seed: 1,
  inputs: { d: 120, v: 8 },
  values: { t: 15, a: 8 / 15, F: 1.6, left: 0.1 },
}
const check = (answers: Record<string, string>) => checkAnswers(spec, problem, answers)

describe('parseQuantity', () => {
  it('takes a number alone to be in the output’s unit', () => {
    expect(parseQuantity(' 7,55 ', 'km/s')).toEqual({ ok: true, value: 7.55 })
    expect(parseQuantity('42 164', 'km')).toEqual({ ok: true, value: 42164 })
    expect(parseQuantity('-1.5e3')).toEqual({ ok: true, value: -1500 })
    expect(parseQuantity('5.', 'm')).toEqual({ ok: true, value: 5 })
  })

  it('converts a unit typed after the number', () => {
    const value = (text: string, unit: string) => {
      const q = parseQuantity(text, unit)
      return q.ok ? q.value : Number.NaN
    }
    expect(value('7550 m/s', 'km/s')).toBeCloseTo(7.55, 12)
    expect(value('7.55km/s', 'km/s')).toBe(7.55)
    expect(value('27 180 km/h', 'km/s')).toBeCloseTo(7.55, 12)
    expect(value('1.5e3 m', 'km')).toBeCloseTo(1.5, 12)
    expect(value('2 min', 's')).toBeCloseTo(120, 12)
    expect(value('180°', 'rad')).toBeCloseTo(Math.PI, 12)
    expect(value('9.81 m·s⁻²', 'm/s²')).toBeCloseTo(9.81, 12)
    // A unit math.js does not know is fine when it is the one asked for.
    expect(value('1.2 AU', 'AU')).toBe(1.2)
  })

  it('tells a unit of something else from one it does not know, and from no number', () => {
    expect(parseQuantity('7.55 km', 'km/s')).toEqual({ ok: false, reason: 'dimension' })
    expect(parseQuantity('7.55 blorp', 'km/s')).toEqual({ ok: false, reason: 'unit' })
    expect(parseQuantity('7.55 km', 'AU')).toEqual({ ok: false, reason: 'unit' })
    expect(parseQuantity('7.55 km')).toEqual({ ok: false, reason: 'unit' })
    // An offset is not a factor: 20 °C is not 20 K times something.
    expect(parseQuantity('20 degC', 'K')).toEqual({ ok: false, reason: 'unit' })
    for (const text of ['', 'abc', 'km/s', '1,234.5', '1.2.3', '-'])
      expect(parseQuantity(text, 'km/s')).toEqual({ ok: false, reason: 'number' })
  })
})

describe('stepNeeds', () => {
  it('lists given values, constants with their value, and earlier steps, each once', () => {
    expect(stepNeeds(spec, 'F')).toEqual([
      { key: 'm', label: 'Mass', kind: 'constant', unit: 'kg', value: 3 },
      { key: 'a', label: 'Deceleration', kind: 'step', unit: 'm/s²' },
    ])
    expect(stepNeeds(spec, 'left').map((n) => [n.label, n.kind])).toEqual([
      ['limit', 'constant'],
      ['Distance', 'input'],
      ['Time', 'step'],
    ])
    expect(stepNeeds(HOHMANN_CALCULATOR, 'at').map((n) => n.key)).toEqual(['r1', 'r2'])
    expect(stepNeeds(spec, 'none')).toEqual([])
  })
})

describe('checkAnswers', () => {
  it('checks only the answers filled in, with units', () => {
    expect(check({ t: '0.25 min', F: ' ' })).toEqual({ t: { status: 'right', rounded: false } })
    expect(check({ t: '15 m' })).toEqual({ t: { status: 'wrong', reason: 'dimension' } })
    expect(check({ t: '15 blorp', a: 'abc' })).toEqual({
      t: { status: 'unreadable', reason: 'unit' },
      a: { status: 'unreadable', reason: 'number' },
    })
  })

  it('says when a wrong answer follows from a wrong earlier one, also through a step left out', () => {
    // t = 10 gives a = 0.8 and F = 2.4.
    const all = check({ t: '10', a: '0.8', F: '2.4' })
    expect(all.t).toEqual({ status: 'wrong', hint: undefined })
    expect(all.a).toEqual({ status: 'wrong', reason: 'carried', from: 't' })
    expect(all.F).toEqual({ status: 'wrong', reason: 'carried', from: 't' })
    expect(check({ t: '10', F: '2.4' }).F).toEqual({ status: 'wrong', reason: 'carried', from: 't' })
    // Wrong for another reason, and nothing earlier to blame.
    expect(check({ t: '10', F: '7' }).F).toEqual({ status: 'wrong', hint: undefined })
    expect(check({ F: '2.4' }).F).toEqual({ status: 'wrong', hint: undefined })
    // Right in spite of the earlier mistake.
    expect(check({ t: '10', F: '1.6' }).F?.status).toBe('right')
  })

  it('recognises rounding: kept too coarsely for later steps, or already spoiling one', () => {
    // 14.9 s is within 1% of 15 s, but 8.1 − 120 / 14.9 = 0.046 is not close to 0.1.
    const rounded = check({ t: '14.9', left: '0.046' })
    expect(rounded.t).toEqual({ status: 'right', rounded: true })
    expect(rounded.left).toEqual({ status: 'wrong', reason: 'rounding' })
    // Four significant figures are always enough, and the last step is not used again.
    expect(check({ a: '0.5333' }).a).toEqual({ status: 'right', rounded: false })
    expect(check({ a: '0.53' }).a).toEqual({ status: 'right', rounded: true })
    expect(check({ F: '1.61' }).F).toEqual({ status: 'right', rounded: false })
  })

  it('gives the author’s note for a known mistake, but not where the answer follows from an earlier one', () => {
    expect(check({ F: '1600' }).F).toEqual({ status: 'wrong', hint: 'Is the mass in grams?' })
    // The same number in the unit it belongs to is right.
    expect(check({ F: '1600 mN' }).F?.status).toBe('right')
    expect(check({ a: '533.333', F: '1600' }).F).toEqual({ status: 'wrong', reason: 'carried', from: 'a' })
  })

  it('accepts a calculator’s own answers for many problems', () => {
    for (let seed = 1; seed <= 50; seed++) {
      const p = practiceProblem(HOHMANN_CALCULATOR, seed) as PracticeProblem
      const answers = Object.fromEntries(Object.entries(p.values).map(([k, v]) => [k, String(v)]))
      for (const c of Object.values(checkAnswers(HOHMANN_CALCULATOR, p, answers)))
        expect(c).toEqual({ status: 'right', rounded: false })
    }
  })
})

describe('practiceOutcome', () => {
  const none = { hinted: false, shown: {} }
  const right = { t: '15', a: '0.5333', F: '1.6', left: '0.1' }

  it('counts a problem right only when every step is, and wrong at the first wrong step', () => {
    expect(practiceOutcome(spec, check({ t: '15' }), none)).toBeNull()
    expect(practiceOutcome(spec, check(right), none)).toBe(true)
    expect(practiceOutcome(spec, check({ t: '15', a: '3' }), none)).toBe(false)
    expect(practiceOutcome(spec, check({ t: '15 m' }), none)).toBe(false)
  })

  it('counts nothing for an unreadable answer, a right one after a hint, or a wrong one on a shown step', () => {
    expect(practiceOutcome(spec, check({ ...right, a: 'abc' }), none)).toBeNull()
    expect(practiceOutcome(spec, check(right), { hinted: true, shown: {} })).toBeNull()
    expect(practiceOutcome(spec, check({ t: '3' }), { hinted: true, shown: { t: true } })).toBeNull()
    // A hint does not excuse a wrong answer, nor does showing another step.
    expect(practiceOutcome(spec, check({ t: '3' }), { hinted: true, shown: {} })).toBe(false)
    expect(practiceOutcome(spec, check({ t: '15', a: '3' }), { hinted: true, shown: { t: true } })).toBe(
      false,
    )
  })
})

describe('nextPracticeSeed', () => {
  const coin: CalculatorSpec = {
    version: 1,
    name: 'Coin',
    inputs: [{ key: 'n', label: 'n', min: 1, max: 2, step: 1 }],
    outputs: [{ key: 'y', label: 'y', expr: '2 * n' }],
  }

  it('gives a problem with different numbers, even when an input has only two values', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const last = practiceProblem(coin, seed)
      let n = seed
      const next = practiceProblem(
        coin,
        nextPracticeSeed(coin, last, () => n++),
      )
      expect(next?.inputs.n).not.toBe(last?.inputs.n)
    }
  })

  it('stops looking when every problem is the same', () => {
    const fixed: CalculatorSpec = { ...coin, inputs: [{ key: 'n', label: 'n', min: 1, max: 1, step: 5 }] }
    let calls = 0
    nextPracticeSeed(fixed, practiceProblem(fixed, 1), () => ++calls)
    expect(calls).toBeLessThanOrEqual(21)
    expect(nextPracticeSeed(coin, null, () => 7)).toBe(7)
  })
})
