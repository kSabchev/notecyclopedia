import { describe, expect, it } from 'vitest'
import { type CalculatorSpec, calculatorSpecSchema, evaluateCalculator } from './calculator'
import { findIssues } from './calculator-check'
import { compileExpr, formulaHelpers } from './calculator-code'
import { limitedEvaluate } from './calculator-math'

// The calculator engine is math.js built from only the parts calculators use. Every operator and function the exports
// support must still evaluate, and give what the exported JavaScript gives.

const inputs = { x: 0.7, y: 2.5, theta: 30, n: 7, m: 3 }
const FORMULAS = [
  'x + y - n * m / y',
  'y ^ m',
  'n % m',
  '-x + +y',
  'x .* y ./ m',
  'sin(x) + cos(x) + tan(x)',
  'asin(x) + acos(x) + atan(x) + atan2(y, n)',
  'sinh(x) + cosh(x) + tanh(x)',
  'sqrt(y) + exp(x) + log(y) + log10(n) + log(n, m)',
  'abs(-y) + sign(-x) + floor(y) + ceil(y) + round(y) + round(x, 1)',
  'min(x, y, n) + max(x, y, n)',
  'pi * e',
  'sin(theta deg)',
  // An output is a number, so logic goes through a condition.
  '(x < y and y <= n or not (n > m) xor (m >= n)) ? 1 : 0',
  '(x > y or n < m) ? 1 : 0',
  'x == y ? 1 : (x != y ? 2 : 3)',
  '2 pi x',
]

function specFor(expr: string): CalculatorSpec {
  return calculatorSpecSchema.parse({
    version: 1,
    name: 'Engine check',
    inputs: Object.entries(inputs).map(([key, value]) => ({ key, label: key, default: value })),
    outputs: [{ key: 'out', label: 'Result', expr }],
  })
}

describe('the calculator engine', () => {
  it.each(FORMULAS)('evaluates %s as the exported JavaScript does', (expr) => {
    const result = evaluateCalculator(specFor(expr), inputs)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    const js = compileExpr(expr, 'js', new Set(Object.keys(inputs)))
    const expected = Number(
      new Function(...Object.keys(inputs), `${formulaHelpers(js, 'js').join('\n')}\nreturn ${js}`)(
        ...Object.values(inputs),
      ),
    )
    expect(result.values.out).toBeCloseTo(expected, 12)
  })

  it('reads units for the unit check, written in the usual ways', () => {
    const spec = calculatorSpecSchema.parse({
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600.4418 },
      constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
      outputs: [
        { key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' },
        // Seconds to minutes, written out: an explicit conversion the check accepts.
        { key: 'T', label: 'Period', unit: 'min', expr: '2 * pi * r / v / 60' },
      ],
    })
    expect(findIssues(spec)).toEqual([])
    const wrong = { ...spec, outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'mu / r' }] }
    expect(findIssues(wrong)).toMatchObject([{ type: 'units', key: 'v' }])
  })

  it('cannot import, define units, or evaluate and parse inside a formula', () => {
    for (const expr of [
      'import({ x: 1 })',
      'createUnit("foo")',
      'evaluate("1 + 1")',
      'parse("1")',
      'simplify("x")',
    ])
      expect(() => limitedEvaluate(expr)).toThrow()
  })

  it('does not know functions the exports do not support', () => {
    for (const expr of ['cbrt(8)', 'hypot(3, 4)', 'factorial(4)', 'random()'])
      expect(() => limitedEvaluate(expr)).toThrow()
  })
})
