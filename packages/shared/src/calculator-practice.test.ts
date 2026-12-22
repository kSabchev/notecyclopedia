import { describe, expect, it } from 'vitest'
import { type CalculatorSpec, evaluateCalculator } from './calculator'
import {
  answerMatches,
  mistakeHint,
  newSetCode,
  parseAnswer,
  practiceProblem,
  practiceRange,
  practiceValue,
  problemSet,
  seededRandom,
  variantSeed,
} from './calculator-practice'

it('matches only configured sign and scale errors after grading', () => {
  const output = {
    key: 'v',
    label: 'Velocity',
    expr: 'x',
    reversedSign: 'direction',
    thousandHigh: 'divide',
    thousandLow: 'multiply',
  }
  expect(mistakeHint(output, 5, -5)).toBe('direction')
  expect(mistakeHint(output, -5002, -5)).toBe('divide')
  expect(mistakeHint(output, 0.005, 5)).toBe('multiply')
  expect(mistakeHint({ ...output, reversedSign: undefined }, -5, 5)).toBeUndefined()
  for (const given of [0, 3, 5, 5.01, -5000, Number.NaN, Number.POSITIVE_INFINITY])
    expect(mistakeHint(output, given, 5)).toBeUndefined()
  expect(mistakeHint(output, -0.0001, 0.0001)).toBeUndefined()
  expect(mistakeHint(output, 1, 0)).toBeUndefined()
})
import { HOHMANN_CALCULATOR } from './orbit'

describe('practice ranges and values', () => {
  it('uses an input’s min and max, and half to double its default where one is missing', () => {
    expect(practiceRange({ key: 'a', label: 'A', default: 10, min: 1, max: 5 })).toEqual({ min: 1, max: 5 })
    expect(practiceRange({ key: 'a', label: 'A', default: 10 })).toEqual({ min: 5, max: 20 })
    expect(practiceRange({ key: 'a', label: 'A', default: 10, min: 8 })).toEqual({ min: 8, max: 20 })
    expect(practiceRange({ key: 'a', label: 'A', default: 10, max: 12 })).toEqual({ min: 5, max: 12 })
    expect(practiceRange({ key: 'a', label: 'A', default: -4 })).toEqual({ min: -8, max: -2 })
    expect(practiceRange({ key: 'a', label: 'A', default: 0 })).toEqual({ min: -1, max: 1 })
    expect(practiceRange({ key: 'a', label: 'A' })).toEqual({ min: 0.5, max: 2 })
    // A min above double the default still gives a range.
    expect(practiceRange({ key: 'a', label: 'A', default: 1, min: 50 })).toEqual({ min: 50, max: 51 })
  })

  it('draws values within the range, on the step when there is one, otherwise to 3 significant figures', () => {
    const random = seededRandom(7)
    for (let i = 0; i < 200; i++) {
      const stepped = practiceValue({ key: 'n', label: 'N', min: 1, max: 10, step: 0.5 }, random)
      expect(stepped).toBeGreaterThanOrEqual(1)
      expect(stepped).toBeLessThanOrEqual(10)
      expect((stepped * 2) % 1).toBe(0)
      const free = practiceValue({ key: 'r', label: 'R', default: 6678 }, random)
      expect(free).toBeGreaterThanOrEqual(3339)
      expect(free).toBeLessThanOrEqual(13356)
      expect(Number(free.toPrecision(3))).toBe(free)
    }
  })
})

describe('practiceProblem', () => {
  it('gives the same problem for the same seed, with the calculator’s exact answers', () => {
    const a = practiceProblem(HOHMANN_CALCULATOR, 42)
    const b = practiceProblem(HOHMANN_CALCULATOR, 42)
    expect(a).toEqual(b)
    expect(a?.inputs).not.toEqual(practiceProblem(HOHMANN_CALCULATOR, 43)?.inputs)
    const exact = evaluateCalculator(HOHMANN_CALCULATOR, a?.inputs ?? {})
    expect(exact.ok && exact.values).toEqual(a?.values)
  })

  it('draws again when the numbers cannot be evaluated, and gives up when none can', () => {
    const sqrt: CalculatorSpec = {
      version: 1,
      name: 'Root',
      inputs: [{ key: 'x', label: 'x', default: 0 }],
      outputs: [{ key: 'y', label: 'y', expr: 'sqrt(x)', precision: 3 }],
    }
    // x is drawn from −1 to 1; a negative x gives a complex root, which is not a number.
    const problem = practiceProblem(sqrt, 1)
    expect(problem?.inputs.x).toBeGreaterThanOrEqual(0)
    const never: CalculatorSpec = {
      ...sqrt,
      inputs: [{ key: 'x', label: 'x', min: -2, max: -1 }],
      outputs: [{ key: 'y', label: 'y', expr: '1 / (x - x)' }],
    }
    expect(practiceProblem(never, 1)).toBeNull()
  })
})

describe('problem sets', () => {
  it('gives every problem of every variant its own seed, the same each time for a set code', () => {
    const seeds = new Set<number>()
    for (let v = 0; v < 30; v++) for (let p = 0; p < 5; p++) seeds.add(variantSeed(123456, v, p))
    expect(seeds.size).toBe(150)
    expect(variantSeed(123456, 2, 1)).toBe(variantSeed(123456, 2, 1))
    expect(variantSeed(123456, 2, 1)).not.toBe(variantSeed(654321, 2, 1))
  })

  it('makes a problem per calculator for each variant, and the same set from the same code', () => {
    const speed: CalculatorSpec = {
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600.4418 },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', precision: 3 }],
    }
    const set = problemSet([HOHMANN_CALCULATOR, speed], { setCode: 482913, labels: ['Ana', 'Boris', 'Vera'] })
    expect(set.map((v) => v.label)).toEqual(['Ana', 'Boris', 'Vera'])
    for (const variant of set) expect(variant.problems).toHaveLength(2)
    // Each problem's answers are the calculator's for its numbers.
    const first = set[0]?.problems[1]
    expect(first?.values.v).toBeCloseTo(Math.sqrt(398600.4418 / (first?.inputs.r ?? 1)), 10)
    // Variants differ; the same code gives the same set.
    expect(set[0]?.problems[0]?.inputs).not.toEqual(set[1]?.problems[0]?.inputs)
    expect(
      problemSet([HOHMANN_CALCULATOR, speed], { setCode: 482913, labels: ['Ana', 'Boris', 'Vera'] }),
    ).toEqual(set)
  })

  it('makes six-digit set codes', () => {
    for (let i = 0; i < 50; i++) {
      const code = newSetCode()
      expect(code).toBeGreaterThanOrEqual(100_000)
      expect(code).toBeLessThan(1_000_000)
    }
  })
})

describe('answers', () => {
  it('reads numbers as students type them', () => {
    expect(parseAnswer('2.43')).toBe(2.43)
    expect(parseAnswer(' 2,43 ')).toBe(2.43)
    expect(parseAnswer('42 164')).toBe(42164)
    expect(parseAnswer('-1.5e3')).toBe(-1500)
    expect(parseAnswer('1,234.5')).toBe(Number.NaN)
    expect(parseAnswer('abc')).toBe(Number.NaN)
    expect(parseAnswer('')).toBe(Number.NaN)
  })

  it('accepts an answer within 1%, or within half the last decimal near zero', () => {
    expect(answerMatches(2.43, 2.4257)).toBe(true)
    expect(answerMatches(2.4, 2.4257)).toBe(false)
    expect(answerMatches(0.0004, 0, 3)).toBe(true)
    expect(answerMatches(0.002, 0, 3)).toBe(false)
    expect(answerMatches(Number.NaN, 1)).toBe(false)
  })
})
