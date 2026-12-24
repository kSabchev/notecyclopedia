import { formatValue } from '@nc/format'
import { type CalculatorSpec, defaultInputs, evaluateCalculator } from './calculator'
import { calculationSteps } from './calculator-steps'

/** A calculator run asked for by an AI (the chat, or an MCP client): what it used, and the working as text. */
export type CalculatorRun =
  | {
      ok: true
      /** The inputs used: the given ones, and defaults for the rest. */
      inputs: Record<string, number>
      values: Record<string, number>
      /** The inputs, the steps with their substitutions, and the full-precision results, for the AI to read. */
      text: string
    }
  | { ok: false; error: string }

/**
 * Run a calculator with the inputs an AI gave as `[{ key, value }]` (checked here: unknown keys and values that are
 * not finite numbers are errors it can fix); inputs left out use their defaults.
 */
export function runCalculator(spec: CalculatorSpec, given: unknown): CalculatorRun {
  const values = new Map<string, number>()
  for (const item of Array.isArray(given) ? (given as { key?: unknown; value?: unknown }[]) : []) {
    const key = String(item?.key ?? '')
    if (!spec.inputs.some((i) => i.key === key))
      return {
        ok: false,
        error: `Unknown input "${key}". The inputs are: ${spec.inputs.map((i) => i.key).join(', ')}.`,
      }
    if (typeof item.value !== 'number' || !Number.isFinite(item.value))
      return { ok: false, error: `The value of "${key}" must be a finite number.` }
    values.set(key, item.value)
  }
  const inputs = { ...defaultInputs(spec), ...Object.fromEntries(values) }
  const result = evaluateCalculator(spec, inputs)
  if (!result.ok) return { ok: false, error: `The calculator failed: ${result.error}` }

  const unit = (u?: string) => (u ? ` ${u}` : '')
  const defaulted = spec.inputs.filter((i) => !values.has(i.key))
  const lines = [
    `Calculator "${spec.name}" with ${spec.inputs.map((i) => `${i.key} = ${inputs[i.key]}${unit(i.unit)}`).join(', ')}.`,
    ...(defaulted.length ? [`Defaults were used for: ${defaulted.map((i) => i.key).join(', ')}.`] : []),
    'Steps:',
    ...calculationSteps(spec, inputs).map(
      (s) =>
        `${s.formula} = ${s.substituted ?? '?'} = ${s.value === null ? '?' : formatValue(s.value, spec.outputs.find((o) => o.key === s.key)?.precision ?? 3)}${unit(s.unit)}`,
    ),
    'Full-precision results (JSON):',
    JSON.stringify(result.values),
  ]
  return { ok: true, inputs, values: result.values, text: lines.join('\n') }
}

/** What an AI needs to call a calculator: the keys, units and defaults of its inputs, and its outputs. */
export function describeCalculator(calc: { id: string; spec: CalculatorSpec }) {
  const { spec } = calc
  return {
    calculatorId: calc.id,
    name: spec.name,
    description: spec.description,
    inputs: spec.inputs.map((i) => ({ key: i.key, label: i.label, unit: i.unit, default: i.default })),
    outputs: spec.outputs.map((o) => ({ key: o.key, label: o.label, unit: o.unit })),
  }
}
