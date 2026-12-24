import { describe, expect, it } from 'vitest'
import type { CalculatorSpec } from './calculator'
import { predictChange, predictFactors, predictRange } from './calculator-predict'

const spec: CalculatorSpec = {
  version: 1,
  name: 'Circular orbit',
  inputs: [
    { key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 12000 },
    { key: 'm', label: 'Mass', unit: 'kg', default: 500 },
    { key: 'z', label: 'Offset', default: 0 },
  ],
  constants: { mu: 398600 },
  outputs: [
    { key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' },
    { key: 'E', label: 'Energy', expr: '-m * mu / (2 * r)' },
    { key: 'd', label: 'Offset doubled', expr: '2 * z' },
  ],
}
const inputs = { r: 7000, m: 500, z: 0 }

describe('predictChange', () => {
  it('compares the result before and after, with everything else unchanged', () => {
    // v falls with the square root of r: ten per cent more radius is 1/√1.1 of the speed.
    const c = predictChange(spec, inputs, 'r', 'v', 1.1)
    expect(c?.to).toBe(7700)
    expect(c?.direction).toBe('down')
    expect(c?.ratio).toBeCloseTo(1 / Math.sqrt(1.1), 12)
    expect(predictChange(spec, inputs, 'm', 'v', 2)).toMatchObject({ direction: 'same', ratio: 1 })
  })

  it('goes by value, so a negative result closer to zero went up', () => {
    const c = predictChange(spec, inputs, 'r', 'E', 1.1)
    expect(c?.direction).toBe('up')
    expect(c?.ratio).toBeCloseTo(1 / 1.1, 12)
  })

  it('gives no ratio from zero, and nothing when a formula fails', () => {
    expect(predictChange(spec, { ...inputs, z: 1 }, 'z', 'd', 2)?.ratio).toBe(2)
    expect(predictChange(spec, inputs, 'z', 'd', 2)).toMatchObject({ direction: 'same', ratio: null })
    expect(predictChange(spec, { ...inputs, r: 0 }, 'r', 'v', 2)).toBeNull()
    expect(predictChange(spec, inputs, 'none', 'v', 2)).toBeNull()
    expect(predictChange(spec, inputs, 'r', 'none', 2)).toBeNull()
  })
})

describe('predictFactors', () => {
  it('offers only changes inside the input’s limits', () => {
    expect(predictFactors(spec, inputs, 'r', 'v')).toEqual([1.1])
    expect(predictFactors(spec, inputs, 'm', 'v')).toEqual([2, 0.5, 1.1, 0.9])
    // Nothing to multiply.
    expect(predictFactors(spec, inputs, 'z', 'd')).toEqual([])
    expect(predictFactors(spec, { ...inputs, r: Number.NaN }, 'r', 'v')).toEqual([])
  })
})

describe('predictRange', () => {
  it('uses the limits, and otherwise holds both values without crossing zero', () => {
    const [r, m] = spec.inputs as [(typeof spec.inputs)[0], (typeof spec.inputs)[0]]
    expect(predictRange(r, { from: 7000, to: 7700 })).toEqual({ from: 6600, to: 12000 })
    // A value typed outside the limits is still on the plot.
    expect(predictRange(r, { from: 400, to: 800 })).toEqual({ from: 400, to: 12000 })
    expect(predictRange(m, { from: 500, to: 1000 })).toEqual({ from: 250, to: 1250 })
    expect(predictRange(m, { from: -4, to: -2 })).toEqual({ from: -5, to: -1 })
  })
})
