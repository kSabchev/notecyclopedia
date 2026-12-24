import { type CalculatorInput, type CalculatorSpec, evaluateCalculator } from './calculator'

/**
 * "What happens to this result when that input changes?", answered by the calculator's own formulas (no AI): the
 * student predicts first, then compares.
 */

/** The changes on offer, as factors of the current value, simplest first. */
export const PREDICT_FACTORS = [2, 0.5, 1.1, 0.9] as const

export type Direction = 'up' | 'down' | 'same'

export interface PredictedChange {
  /** The input before and after. */
  from: number
  to: number
  before: number
  after: number
  direction: Direction
  /** How many times larger the result became; null when it was zero or changed sign. */
  ratio: number | null
}

const inRange = (input: CalculatorInput, value: number) =>
  (input.min === undefined || value >= input.min) && (input.max === undefined || value <= input.max)

/** The result before and after one input is multiplied by `factor`, the rest unchanged; null when it cannot be computed. */
export function predictChange(
  spec: CalculatorSpec,
  inputs: Record<string, number>,
  inputKey: string,
  outputKey: string,
  factor: number,
): PredictedChange | null {
  const from = inputs[inputKey]
  if (from === undefined || !Number.isFinite(from)) return null
  // Without the noise of the multiplication (7000 × 1.1 = 7700.000000000001).
  const to = Number((from * factor).toPrecision(12))
  const first = evaluateCalculator(spec, inputs)
  const second = evaluateCalculator(spec, { ...inputs, [inputKey]: to })
  const before = first.ok ? first.values[outputKey] : undefined
  const after = second.ok ? second.values[outputKey] : undefined
  if (before === undefined || after === undefined) return null
  // A result that does not depend on the input can still differ in its last digits.
  const same = Math.abs(after - before) <= 1e-9 * Math.max(Math.abs(before), Math.abs(after))
  const ratio = before === 0 || before * after < 0 ? null : after / before
  return { from, to, before, after, direction: same ? 'same' : after > before ? 'up' : 'down', ratio }
}

/**
 * The factors that can be asked about for an input: they change it, stay within its limits, and leave a result to
 * compare. None for an input that is zero or fixed.
 */
export function predictFactors(
  spec: CalculatorSpec,
  inputs: Record<string, number>,
  inputKey: string,
  outputKey: string,
): number[] {
  const input = spec.inputs.find((i) => i.key === inputKey)
  const value = inputs[inputKey]
  if (!input || !value || !Number.isFinite(value)) return []
  return PREDICT_FACTORS.filter(
    (factor) =>
      inRange(input, value * factor) && predictChange(spec, inputs, inputKey, outputKey, factor) !== null,
  )
}

/** The x range to plot a change over: the input's limits, widened to hold both values when it has none. */
export function predictRange(input: CalculatorInput, change: { from: number; to: number }) {
  const lo = Math.min(change.from, change.to)
  const hi = Math.max(change.from, change.to)
  const room = (hi - lo) * 0.5
  // Without a limit, stay on the same side of zero: many formulas divide by the input.
  const from = input.min ?? (lo > 0 ? Math.max(lo - room, lo / 2) : lo - room)
  const to = input.max ?? (hi < 0 ? Math.min(hi + room, hi / 2) : hi + room)
  return { from: Math.min(from, lo), to: Math.max(to, hi) }
}
