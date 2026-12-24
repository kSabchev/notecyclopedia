import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import { describeCalculator, runCalculator } from './calculator-run'

const spec: CalculatorSpec = {
  version: 1,
  name: 'Circular speed',
  inputs: [
    { key: 'mu', label: 'Gravitational parameter', unit: 'km³/s²', default: 398600 },
    { key: 'r', label: 'Radius', unit: 'km', default: 7000 },
  ],
  outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', precision: 3 }],
}

describe('runCalculator', () => {
  it('runs with the given inputs and defaults for the rest, with the steps', () => {
    const run = runCalculator(spec, [{ key: 'r', value: 6378 }])
    expect(run.ok).toBe(true)
    if (!run.ok) return
    expect(run.inputs).toEqual({ mu: 398600, r: 6378 })
    expect(run.values.v).toBeCloseTo(7.90545, 5)
    expect(run.text.split('\n')).toEqual([
      'Calculator "Circular speed" with mu = 398600 km³/s², r = 6378 km.',
      'Defaults were used for: mu.',
      'Steps:',
      'v = sqrt(mu / r) = sqrt((398600 km³/s²) / (6378 km)) = 7.905 km/s',
      'Full-precision results (JSON):',
      JSON.stringify(run.values),
    ])
  })

  it('explains what is wrong with the inputs, or why it failed', () => {
    expect(runCalculator(spec, [{ key: 'x', value: 1 }])).toEqual({
      ok: false,
      error: 'Unknown input "x". The inputs are: mu, r.',
    })
    expect(runCalculator(spec, [{ key: 'r', value: '7000' }])).toEqual({
      ok: false,
      error: 'The value of "r" must be a finite number.',
    })
    const run = runCalculator(spec, [{ key: 'r', value: 0 }])
    expect(run).toEqual({ ok: false, error: expect.stringMatching(/^The calculator failed: /) })
    // Not a list: all defaults.
    expect(runCalculator(spec, null)).toMatchObject({ ok: true, inputs: { mu: 398600, r: 7000 } })
  })

  it('describes a calculator by its keys, units and defaults', () => {
    expect(describeCalculator({ id: 'c1', spec })).toEqual({
      calculatorId: 'c1',
      name: 'Circular speed',
      description: undefined,
      inputs: [
        { key: 'mu', label: 'Gravitational parameter', unit: 'km³/s²', default: 398600 },
        { key: 'r', label: 'Radius', unit: 'km', default: 7000 },
      ],
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s' }],
    })
  })
})
