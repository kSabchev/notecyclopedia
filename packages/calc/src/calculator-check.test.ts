import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import { type ConstantRule, findIssues, moveInputToConstants, parseUnit } from './calculator-check'
import { diffSpecs } from './calculator-diff'

const MU: ConstantRule = {
  key: /^(mu|gm)(_[a-z0-9]+)?$/i,
  label: /gravitational parameter/i,
  symbol: (key) => `μ${key.slice(2)}`,
}
const checkCalculator = (spec: CalculatorSpec) => findIssues(spec, [MU])
const inputToConstant = (spec: CalculatorSpec, key: string) => moveInputToConstants(spec, key, [MU])

const orbit: CalculatorSpec = {
  version: 1,
  name: 'Circular orbit',
  inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
  constants: { mu: 398600 },
  constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
  outputs: [
    { key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' },
    { key: 'T', label: 'Period', unit: 's', expr: '2 * pi * r / v' },
  ],
}

describe('parseUnit', () => {
  it('reads superscripts, plain exponents and degrees', () => {
    for (const text of ['km³/s²', 'km3/s2', 'km^3/s^2', 'm·s⁻¹', '°', 'kg m/s^2'])
      expect(parseUnit(text), text).toBeTruthy()
  })
  it('tells a missing unit from an unknown one', () => {
    expect(parseUnit(undefined)).toBeUndefined()
    expect(parseUnit('')).toBeUndefined()
    expect(parseUnit('AU')).toBeNull()
    expect(parseUnit('%')).toBeNull()
  })
})

describe('checkCalculator', () => {
  it('finds nothing in a correct calculator', () => {
    expect(checkCalculator(orbit)).toEqual([])
  })

  it('flags % followed by + or -, which reads as a remainder, until brackets settle it', () => {
    const withFormula = (expr: string): CalculatorSpec => ({
      version: 1,
      name: 'Interest',
      inputs: [
        { key: 'r', label: 'Rate', default: 5 },
        { key: 'n', label: 'Count', default: 3 },
      ],
      outputs: [{ key: 'f', label: 'Factor', expr }],
    })
    const percent = (expr: string) => checkCalculator(withFormula(expr)).filter((i) => i.type === 'percent')
    for (const expr of ['r% + 1', 'r% - 1', 'n % -r', '2 * (r% + 1)'])
      expect(percent(expr), expr).toEqual([{ type: 'percent', key: 'f', label: 'Factor' }])
    for (const expr of ['(r%) + 1', 'n % (-r)', '1 + r%', 'r% * n', 'n % r - 1', 'r / 100 + 1'])
      expect(percent(expr), expr).toEqual([])
  })

  it('flags a gravitational parameter given as an input, and turns it into a constant', () => {
    const asInput: CalculatorSpec = {
      ...orbit,
      constants: undefined,
      constantMetadata: undefined,
      inputs: [
        ...orbit.inputs,
        { key: 'mu', label: 'Gravitational parameter', unit: 'km³/s²', default: 398600 },
      ],
    }
    expect(checkCalculator(asInput)).toEqual([
      { type: 'constant-input', key: 'mu', label: 'Gravitational parameter' },
    ])
    for (const flagged of [
      { key: 'GM', label: 'Mass parameter' },
      { key: 'mu_moon', label: 'Moon' },
      { key: 'k', label: 'Standard gravitational parameter' },
    ])
      expect(
        checkCalculator({ ...orbit, inputs: [...orbit.inputs, { ...flagged, default: 1 }] }).map(
          (i) => i.type,
        ),
        flagged.key,
      ).toContain('constant-input')
    // Same key, so the formulas are unchanged; its default becomes the value, its label and unit the description.
    const fixed = inputToConstant(asInput, 'mu')
    expect(fixed.inputs.map((i) => i.key)).toEqual(['r'])
    expect(fixed.constants).toEqual({ mu: 398600 })
    expect(fixed.constantMetadata).toEqual({
      mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' },
    })
    expect(checkCalculator(fixed)).toEqual([])
    // A calculator keeps at least one input, and a value without a default cannot become a constant.
    const only = { ...asInput, inputs: [asInput.inputs[1]!] }
    expect(inputToConstant(only, 'mu')).toBe(only)
    const noDefault = { ...asInput, inputs: [orbit.inputs[0]!, { key: 'mu', label: 'μ' }] }
    expect(inputToConstant(noDefault, 'mu')).toBe(noDefault)
  })

  it('reports a formula whose units do not give the output unit', () => {
    const wrong = { ...orbit, outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'mu / r^2' }] }
    expect(checkCalculator(wrong)).toEqual([
      { type: 'units', key: 'v', label: 'Speed', expected: 'km/s', actual: 'm / s^2' },
    ])
  })

  it('reports adding quantities of different kinds', () => {
    const wrong = { ...orbit, outputs: [{ key: 'x', label: 'Sum', unit: 'km', expr: 'r + mu' }] }
    expect(checkCalculator(wrong)).toContainEqual({
      type: 'units',
      key: 'x',
      label: 'Sum',
      expected: 'km',
      actual: null,
    })
  })

  it('distinguishes a mislabeled speed from a converted speed without cascading into later steps', () => {
    const speed = { key: 'v', label: 'Speed', unit: 'm/s', expr: 'sqrt(mu / r)' }
    const distance = { key: 'd', label: 'Distance', unit: 'm', expr: 'v * t' }
    const spec = {
      ...orbit,
      inputs: [...orbit.inputs, { key: 't', label: 'Time', unit: 's', default: 10 }],
      outputs: [speed, distance],
    }
    expect(checkCalculator(spec)).toEqual([
      { type: 'scale', key: 'v', label: 'Speed', unit: 'm/s', factor: 1000 },
    ])
    for (const expr of ['1000 * sqrt(mu / r)', 'sqrt(mu / r) / 0.001', 'sqrt(1000000 * mu / r)']) {
      expect(checkCalculator({ ...spec, outputs: [{ ...speed, expr }, distance] })).toEqual([])
    }
  })

  it('checks scale independently of the input value and skips ambiguous conversions', () => {
    const spec: CalculatorSpec = {
      version: 1,
      name: 'Distance',
      inputs: [{ key: 'd', label: 'Distance', default: 0, unit: 'm' }],
      outputs: [{ key: 'x', label: 'Length', unit: 'km', expr: 'd' }],
    }
    expect(checkCalculator(spec)).toMatchObject([{ type: 'scale', factor: 0.001 }])
    expect(
      checkCalculator({
        ...spec,
        inputs: [...spec.inputs, { key: 'conversion', label: 'Scale', default: 0.001 }],
        outputs: [{ ...spec.outputs[0]!, expr: 'd * conversion' }],
      }),
    ).toEqual([])
  })

  it('accepts unit conversions written as numbers and angles in degrees', () => {
    const spec: CalculatorSpec = {
      version: 1,
      name: 'Projectile',
      inputs: [
        { key: 'v_kmh', label: 'Speed', unit: 'km/h', default: 72 },
        { key: 'theta', label: 'Angle', unit: 'deg', default: 30 },
        { key: 'g', label: 'Gravity', unit: 'm/s²', default: 9.81 },
      ],
      outputs: [
        { key: 'v', label: 'Speed', unit: 'm/s', expr: 'v_kmh / 3.6' },
        { key: 'T', label: 'Flight time', unit: 's', expr: '2 * v * sin(theta deg) / g' },
        { key: 'alpha', label: 'Angle back', unit: 'deg', expr: 'atan2(1, 1) * 180 / pi' },
      ],
    }
    expect(checkCalculator(spec)).toEqual([])
  })

  it('flags a written-out conversion that goes the wrong way or does not match the units', () => {
    const speed = (expr: string): CalculatorSpec => ({
      version: 1,
      name: 'Speed',
      inputs: [{ key: 'v_kmh', label: 'Speed', unit: 'km/h', default: 72 }],
      outputs: [{ key: 'v', label: 'Speed in m/s', unit: 'm/s', expr }],
    })
    const kmh = 1 / 3.6
    // Correct either way it is written.
    for (const expr of ['v_kmh / 3.6', 'v_kmh * 1000 / 3600', '(v_kmh / 3.6)'])
      expect(checkCalculator(speed(expr))).toEqual([])
    // The inverse of the conversion: it multiplies where it should divide.
    expect(checkCalculator(speed('v_kmh * 3.6'))).toMatchObject([
      { type: 'conversion', key: 'v', unit: 'm/s', used: 3.6, reversed: true },
    ])
    expect(checkCalculator(speed('v_kmh * 3.6'))[0]).toMatchObject({ factor: Number(kmh.toPrecision(10)) })
    // Another number: neither the conversion nor its inverse.
    expect(checkCalculator(speed('v_kmh / 3.5'))).toMatchObject([{ type: 'conversion', reversed: false }])
    // A wrong result is not carried into the next formula.
    const next = speed('v_kmh * 3.6')
    next.inputs.push({ key: 't', label: 'Time', unit: 's', default: 10 })
    next.outputs.push({ key: 'd', label: 'Distance', unit: 'm', expr: 'v * t' })
    expect(checkCalculator(next).map((i) => i.type)).toEqual(['conversion'])
  })

  it('leaves numbers alone when the units need no converting', () => {
    const spec: CalculatorSpec = {
      ...orbit,
      outputs: [
        ...orbit.outputs,
        { key: 'eps', label: 'Energy', unit: 'km²/s²', expr: '-mu / (2 * r)' },
        { key: 'E', label: 'Energy in J/kg', unit: 'J/kg', expr: '-mu / (2 * r) * 1000000' },
      ],
    }
    expect(checkCalculator(spec)).toEqual([])
    // The period in seconds, labelled minutes: the 2π does not hide it any more.
    expect(
      checkCalculator({
        ...orbit,
        outputs: [orbit.outputs[0]!, { key: 'T', label: 'Period', unit: 'min', expr: '2 * pi * r / v' }],
      }),
    ).toMatchObject([{ type: 'conversion', key: 'T', reversed: false }])
  })

  it('skips formulas that use a unit math.js does not know, instead of guessing', () => {
    const spec: CalculatorSpec = {
      version: 1,
      name: 'Distance',
      inputs: [{ key: 'd', label: 'Distance', unit: 'AU', default: 1 }],
      outputs: [
        { key: 'km', label: 'Distance', unit: 'km', expr: 'd * 149597870.7' },
        { key: 'm', label: 'Distance', unit: 'm', expr: 'km * 1000' },
      ],
    }
    expect(checkCalculator(spec)).toEqual([])
  })

  it('does not unit-check formulas that use a constant without a stated unit', () => {
    const spec: CalculatorSpec = {
      version: 1,
      name: 'Period',
      inputs: [{ key: 'a', label: 'Semi-major axis', unit: 'km', default: 7000 }],
      constants: { mu_E: 398600.4418 },
      outputs: [{ key: 'T', label: 'Period', unit: 's', expr: '2 * pi * sqrt(a^3 / mu_E)' }],
    }
    expect(checkCalculator(spec)).toEqual([])
    const withUnit = { ...spec, constantMetadata: { mu_E: { name: 'Earth μ', symbol: 'μ', unit: 'km³/s²' } } }
    expect(checkCalculator(withUnit)).toEqual([])
    const wrong = {
      ...withUnit,
      outputs: [{ key: 'T', label: 'Period', unit: 's', expr: '2 * pi * sqrt(a^2 / mu_E)' }],
    }
    expect(checkCalculator(wrong)).toEqual([
      { type: 'units', key: 'T', label: 'Period', expected: 's', actual: 's / m^0.5' },
    ])
  })

  it('reports unused inputs and constants, and formulas that fail with the defaults', () => {
    const spec: CalculatorSpec = {
      ...orbit,
      inputs: [...orbit.inputs, { key: 'm', label: 'Mass', unit: 'kg', default: 1000 }],
      constants: { ...orbit.constants, G: 6.674e-20 },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / (r - 7000))' }],
    }
    const issues = checkCalculator(spec)
    expect(issues).toContainEqual({ type: 'unused', key: 'm', label: 'Mass' })
    expect(issues).toContainEqual({ type: 'unused', key: 'G', label: 'G' })
    expect(issues).toContainEqual({ type: 'evaluation', key: 'v', message: 'Speed is not finite' })
  })
})

describe('diffSpecs', () => {
  it('lists changed formulas, added and removed items, and text changes', () => {
    const revised: CalculatorSpec = {
      ...orbit,
      theory: 'Gravity provides the centripetal force.',
      constants: { mu: 398600.4418 },
      outputs: [
        { key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', explanation: 'From μ/r² = v²/r.' },
        { key: 'P', label: 'Period', unit: 'min', expr: '2 * pi * r / v / 60' },
      ],
    }
    expect(diffSpecs(orbit, revised)).toEqual([
      {
        area: 'calculator',
        key: 'theory',
        field: 'theory',
        before: null,
        after: 'Gravity provides the centripetal force.',
      },
      { area: 'output', key: 'T', field: 'removed', before: 'T = 2 * pi * r / v [s]', after: null },
      { area: 'output', key: 'v', field: 'explanation', before: null, after: 'From μ/r² = v²/r.' },
      { area: 'output', key: 'P', field: 'added', before: null, after: 'P = 2 * pi * r / v / 60 [min]' },
      { area: 'constant', key: 'mu', field: 'value', before: '398600', after: '398600.4418' },
    ])
    expect(diffSpecs(orbit, orbit)).toEqual([])
    const unitless: CalculatorSpec = { ...orbit, constants: { g0: 9.81 } }
    const withUnit = {
      ...unitless,
      constantMetadata: { g0: { name: 'Standard gravity', symbol: 'g₀', unit: 'm/s²' } },
    }
    expect(diffSpecs(unitless, withUnit)).toEqual([
      { area: 'constant', key: 'g0', field: 'unit', before: null, after: 'm/s²' },
    ])
  })
})
