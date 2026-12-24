import { type CalculatorSpec, evaluateCalculator } from './calculator'
import { parseUnit } from './calculator-check'
import {
  type PracticeProblem,
  answerMatches,
  mistakeHint,
  newPracticeSeed,
  parseAnswer,
  practiceProblem,
} from './calculator-practice'
import { substitutionParts } from './calculator-steps'

/**
 * Working through a practice problem a step at a time, with no AI: what each step needs, answers with units, and why
 * a wrong intermediate answer is wrong, all from the calculator's own formulas.
 */

/** Something a step's formula uses: a given value, a constant (with its value) or an earlier step. */
export interface StepNeed {
  key: string
  label: string
  kind: 'input' | 'constant' | 'step'
  unit?: string
  /** Constants only: the problem's given values are listed with it, and an earlier step is for the student. */
  value?: number
}

/** What an output's formula uses, each once, in the order it appears. */
export function stepNeeds(spec: CalculatorSpec, key: string): StepNeed[] {
  const output = spec.outputs.find((o) => o.key === key)
  if (!output) return []
  const known = new Map<string, StepNeed>()
  for (const i of spec.inputs) known.set(i.key, { key: i.key, label: i.label, kind: 'input', unit: i.unit })
  for (const [k, value] of Object.entries(spec.constants ?? {})) {
    const meta = spec.constantMetadata?.[k]
    known.set(k, { key: k, label: meta?.name ?? k, kind: 'constant', unit: meta?.unit, value })
  }
  for (const o of spec.outputs) known.set(o.key, { key: o.key, label: o.label, kind: 'step', unit: o.unit })
  const keys = substitutionParts(output.expr, new Set(known.keys())).flatMap((p) =>
    typeof p === 'string' ? [] : [p.key],
  )
  return [...new Set(keys)].map((k) => known.get(k) as StepNeed)
}

/** The earlier steps an output is worked out from, directly or through other steps, in calculator order. */
function earlierSteps(spec: CalculatorSpec, key: string): string[] {
  const found = new Set<string>()
  const visit = (k: string) => {
    for (const need of stepNeeds(spec, k))
      if (need.kind === 'step' && need.key !== key && !found.has(need.key)) {
        found.add(need.key)
        visit(need.key)
      }
  }
  visit(key)
  return spec.outputs.filter((o) => found.has(o.key)).map((o) => o.key)
}

export type Quantity =
  | { ok: true; value: number }
  /** `number`: not a number; `unit`: a unit that is not known here; `dimension`: a unit of something else. */
  | { ok: false; reason: 'number' | 'unit' | 'dimension' }

const compact = (unit: string | undefined) => (unit ?? '').replace(/\s+/g, '')

/**
 * An answer as a student types it, in the output's unit: a number alone ("7,55") is taken to be in that unit, and a
 * number with a unit ("7550 m/s") is converted to it.
 */
export function parseQuantity(text: string, unit?: string): Quantity {
  const match = /^\s*([-+]?[\d\s.,]*\d\.?(?:e[-+]?\d+)?)\s*([\p{L}°].*)?$/iu.exec(text)
  const value = parseAnswer(match?.[1] ?? '')
  if (Number.isNaN(value)) return { ok: false, reason: 'number' }
  const typed = match?.[2]?.trim()
  if (!typed || compact(typed) === compact(unit)) return { ok: true, value }
  const from = parseUnit(typed)
  const to = parseUnit(unit)
  // Temperatures with an offset (°C) are not a plain factor apart, so they are not converted.
  const offset = (u: typeof from) => u?.units.some((part) => part.unit.offset)
  if (!from || !to || offset(from) || offset(to)) return { ok: false, reason: 'unit' }
  if (from.dimensions.some((d, i) => Math.abs(d - (to.dimensions[i] ?? 0)) > 1e-9))
    return { ok: false, reason: 'dimension' }
  return { ok: true, value: (value * from.value) / to.value }
}

export type AnswerCheck =
  /** `rounded`: right within 1%, but too rounded to carry into the steps that use it. */
  | { status: 'right'; rounded: boolean }
  /**
   * `dimension`: in a unit of something else. `carried`: right for the student's own answer to step `from`, which is
   * wrong. `rounding`: right for the student's earlier answers, which were rounded too much. `hint`: the author's
   * note for a known mistake.
   */
  | { status: 'wrong'; reason?: 'dimension' | 'carried' | 'rounding'; from?: string; hint?: string }
  /** Neither right nor wrong: not a number, or a unit that is not known. */
  | { status: 'unreadable'; reason: 'number' | 'unit' }

/** Rounding to 4 significant figures is at most this far off, so an answer kept to 4 figures is never flagged. */
const CARRIED_PRECISION = 0.0005

/** Checks every answer that was filled in, by output key. Answers left empty are not in the result. */
export function checkAnswers(
  spec: CalculatorSpec,
  problem: PracticeProblem,
  answers: Record<string, string>,
): Record<string, AnswerCheck> {
  const given = new Map<string, number>()
  const checks: Record<string, AnswerCheck> = {}
  for (const output of spec.outputs) {
    const text = answers[output.key]
    if (!text?.trim()) continue
    const quantity = parseQuantity(text, output.unit)
    if (!quantity.ok) {
      checks[output.key] =
        quantity.reason === 'dimension'
          ? { status: 'wrong', reason: 'dimension' }
          : { status: 'unreadable', reason: quantity.reason }
      continue
    }
    given.set(output.key, quantity.value)
    const exact = problem.values[output.key] ?? Number.NaN
    if (answerMatches(quantity.value, exact, output.precision ?? 3)) {
      const usedLater = spec.outputs.some((o) => stepNeeds(spec, o.key).some((n) => n.key === output.key))
      const off = Math.abs(quantity.value - exact) > Math.abs(exact) * CARRIED_PRECISION
      checks[output.key] = { status: 'right', rounded: usedLater && off }
      continue
    }
    checks[output.key] = carriedMistake(spec, problem, output.key, given, checks) ?? {
      status: 'wrong',
      hint: mistakeHint(output, quantity.value, exact),
    }
  }
  return checks
}

/** Whether a wrong answer is what the formulas give for the student's own earlier answers. */
function carriedMistake(
  spec: CalculatorSpec,
  problem: PracticeProblem,
  key: string,
  given: Map<string, number>,
  checks: Record<string, AnswerCheck>,
): AnswerCheck | undefined {
  const steps = earlierSteps(spec, key)
  const own = steps.filter((k) => given.has(k))
  if (!own.length) return
  const result = evaluateCalculator(
    {
      ...spec,
      constants: { ...spec.constants, ...Object.fromEntries(own.map((k) => [k, given.get(k) as number])) },
      outputs: spec.outputs.filter((o) => o.key === key || (steps.includes(o.key) && !given.has(o.key))),
    },
    problem.inputs,
  )
  const output = spec.outputs.find((o) => o.key === key)
  if (!result.ok || !answerMatches(given.get(key) as number, result.values[key] as number, output?.precision))
    return
  const from = own.find((k) => checks[k]?.status === 'wrong')
  return from ? { status: 'wrong', reason: 'carried', from } : { status: 'wrong', reason: 'rounding' }
}

/**
 * What a check adds to the student's progress: false as soon as an answer is wrong, unless that step had been shown;
 * true when every step is right without hints; otherwise nothing yet. A problem counts once, so the caller stops
 * asking after the first true or false.
 */
export function practiceOutcome(
  spec: CalculatorSpec,
  checks: Record<string, AnswerCheck>,
  help: { hinted: boolean; shown: Record<string, boolean> },
): boolean | null {
  if (Object.entries(checks).some(([key, c]) => c.status === 'wrong' && !help.shown[key])) return false
  if (help.hinted) return null
  return spec.outputs.every((o) => checks[o.key]?.status === 'right') ? true : null
}

/** A seed for another problem, with inputs that differ from the last one (inputs with few values can repeat). */
export function nextPracticeSeed(
  spec: CalculatorSpec,
  last: PracticeProblem | null,
  newSeed: () => number = newPracticeSeed,
): number {
  let seed = newSeed()
  for (let attempt = 0; last && attempt < 20; attempt++) {
    const next = practiceProblem(spec, seed)
    if (next && spec.inputs.some((i) => next.inputs[i.key] !== last.inputs[i.key])) break
    seed = newSeed()
  }
  return seed
}
