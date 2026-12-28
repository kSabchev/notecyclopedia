import type { FunctionNode, MathNode, OperatorNode, ParenthesisNode, SymbolNode } from 'mathjs'
import { type CalculatorSpec, defaultInputs, evaluateCalculator } from './calculator'
import { limitedEvaluate, limitedParse, math } from './calculator-math'

/** Automatic checks of a calculator, without AI: units of each formula, unused inputs, constants given as inputs. */

/**
 * A quantity that is a constant of nature in some field (such as μ in astrodynamics), recognised by an input's key or
 * label. The engine knows no field: whoever uses it passes the rules.
 */
export interface ConstantRule {
  key: RegExp
  label: RegExp
  /** The usual symbol for a key, e.g. `mu_moon` → `μ_moon`; the key itself without one. */
  symbol?: (key: string) => string
}

/** Whether an input is really a constant by one of the rules. */
export function matchesConstant(
  input: { key: string; label: string },
  rules: readonly ConstantRule[],
): boolean {
  return rules.some((rule) => rule.key.test(input.key) || rule.label.test(input.label))
}

/**
 * The calculator with an input turned into a constant of the same key (so its formulas stay as they are), valued at
 * the input's default and described by its label and unit. Unchanged when the input has no default, or is the only
 * input (a calculator needs one).
 */
export function moveInputToConstants(
  spec: CalculatorSpec,
  key: string,
  rules: readonly ConstantRule[] = [],
): CalculatorSpec {
  const input = spec.inputs.find((i) => i.key === key)
  if (!input || input.default === undefined || spec.inputs.length === 1) return spec
  const symbol = rules.find((rule) => rule.key.test(key))?.symbol?.(key) ?? key
  return {
    ...spec,
    inputs: spec.inputs.filter((i) => i.key !== key),
    constants: { ...spec.constants, [key]: input.default },
    ...(input.unit && {
      constantMetadata: {
        ...spec.constantMetadata,
        [key]: {
          name: input.label.slice(0, 120),
          symbol: symbol.slice(0, 32),
          unit: input.unit.slice(0, 40),
        },
      },
    }),
  }
}

/** A problem found without AI: a formula that fails, an unused value, or units that do not add up. */
export type CalculatorIssue =
  | { type: 'scale'; key: string; label: string; unit: string; factor: number }
  | { type: 'evaluation'; key?: string; message: string }
  | { type: 'unused'; key: string; label: string }
  /** An input that is a physical constant (such as μ): nobody changes it per problem, so it belongs in constants. */
  | { type: 'constant-input'; key: string; label: string }
  /**
   * `%` followed by `+` or `-`, as in `r% + 1`: read as the remainder of `r` divided by `+1`, not as a percentage plus 1
   * (math.js 15 changed this). Brackets settle it either way.
   */
  | { type: 'percent'; key: string; label: string }
  | {
      type: 'units'
      key: string
      label: string
      /** The output's unit as written; null when it has none. */
      expected: string | null
      /** What the formula gives, in SI units; null when it adds quantities of different kinds. */
      actual: string | null
    }

const SUPERSCRIPT: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁻': '-',
}

/** math.js dimension index of angles; degrees and radians are treated as plain numbers. */
const ANGLE = 7

/**
 * A unit as math.js reads it, accepting common spellings: `km³/s²`, `km3/s2`, `m·s⁻¹`, `°`.
 * Undefined when there is no unit (a plain number), null when math.js does not know it (e.g. `AU`, `%`).
 */
export function parseUnit(text: string | undefined): math.Unit | null | undefined {
  if (!text?.trim()) return undefined
  const normalised = text
    .trim()
    .replace(/°/g, 'deg')
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+/g, (m) => `^${[...m].map((c) => SUPERSCRIPT[c]).join('')}`)
    .replace(/[·⋅]/g, ' ')
    .replace(/([A-Za-zµμ])(\d+)/g, '$1^$2')
  try {
    return math.unit(1, normalised)
  } catch {
    return null
  }
}

const dimensionless = (u: math.Unit) => u.dimensions.every((d, i) => i === ANGLE || Math.abs(d) < 1e-9)
const sameDimensions = (a: number[], b: number[]) =>
  a.every((d, i) => i === ANGLE || Math.abs(d - (b[i] ?? 0)) < 1e-9)
const NO_DIMENSIONS = Array<number>(9).fill(0)

// parseUnit builds one unit, whose normalized value is the multiplier to SI.
// Angles, unitless factors and offset units do not give a reliable scale here.
function unitScale(unit: math.Unit | null | undefined): number | undefined {
  if (!unit || dimensionless(unit) || unit.dimensions[ANGLE] || unit.units.some((part) => part.unit.offset))
    return
  return unit.value
}

// Infer only simple multiplicative expressions. A numeric literal or an unlabelled
// symbol could already convert units, so never guess its purpose or carry it forward.
function formulaScale(node: MathNode, scales: Map<string, number>): number | undefined {
  switch (node.type) {
    case 'SymbolNode':
      return scales.get((node as SymbolNode).name)
    case 'ParenthesisNode':
      return formulaScale((node as ParenthesisNode).content, scales)
    case 'FunctionNode': {
      const { fn, args } = node as FunctionNode
      if (fn.name !== 'sqrt' || !args[0]) return
      const scale = formulaScale(args[0], scales)
      return scale === undefined ? undefined : Math.sqrt(scale)
    }
    case 'OperatorNode': {
      const { op, args } = node as OperatorNode
      if ((op !== '*' && op !== '/') || !args[0] || !args[1]) return
      const a = formulaScale(args[0], scales)
      const b = formulaScale(args[1], scales)
      if (a === undefined || b === undefined) return
      return op === '*' ? a * b : a / b
    }
  }
}

/** The symbols a formula uses. */
/** A remainder whose divisor is a bare signed term: `a % -b` or `a% + b`, written without brackets. */
function signedRemainder(node: MathNode): boolean {
  if (node.type !== 'OperatorNode' || (node as OperatorNode).fn !== 'mod') return false
  const divisor = (node as OperatorNode).args[1]
  return (
    divisor?.type === 'OperatorNode' &&
    ['unaryMinus', 'unaryPlus'].includes((divisor as OperatorNode).fn as string)
  )
}

function symbolsOf(node: MathNode): string[] {
  return node
    .filter((n: MathNode) => n.type === 'SymbolNode')
    .map((n: MathNode) => (n as MathNode & { name: string }).name)
}

/**
 * Checks that need no AI: every formula evaluates with the default values, every input and constant is used,
 * and each formula's units give the unit of its output. Inputs without a unit count as plain numbers, so a
 * physical constant written into a formula as a number shows up as a unit mismatch; formulas using a constant
 * without a stated unit, or a unit math.js does not know, are not unit-checked.
 */
export function findIssues(spec: CalculatorSpec, rules: readonly ConstantRule[] = []): CalculatorIssue[] {
  const issues: CalculatorIssue[] = []
  const run = evaluateCalculator(spec, defaultInputs(spec))
  if (!run.ok) issues.push({ type: 'evaluation', key: run.key, message: run.error })

  const formulas = spec.outputs.map((out) => {
    const node = limitedParse(out.expr)
    return { out, node, symbols: symbolsOf(node) }
  })
  const used = new Set(formulas.flatMap(({ symbols }) => symbols))
  for (const input of spec.inputs)
    if (!used.has(input.key)) issues.push({ type: 'unused', key: input.key, label: input.label })
  for (const input of spec.inputs)
    if (matchesConstant(input, rules))
      issues.push({ type: 'constant-input', key: input.key, label: input.label })
  for (const key of Object.keys(spec.constants ?? {}))
    if (!used.has(key)) issues.push({ type: 'unused', key, label: spec.constantMetadata?.[key]?.name ?? key })
  for (const { out, node } of formulas)
    if (node.filter(signedRemainder).length) issues.push({ type: 'percent', key: out.key, label: out.label })

  // Units: evaluate again with every value carrying its unit. Values with an unknown unit, and everything
  // computed from them, are skipped rather than guessed.
  const scope = new Map<string, unknown>()
  const scales = new Map<string, number>()
  const unknown = new Set<string>()
  const withUnit = (key: string, value: number, unitText: string | undefined) => {
    const unit = parseUnit(unitText)
    const scale = unitScale(unit)
    if (scale !== undefined) scales.set(key, scale)
    if (unit === null) unknown.add(key)
    else scope.set(key, unit === undefined || dimensionless(unit) ? value : math.multiply(value, unit))
  }
  // A constant without a stated unit (AI-made calculators often have none) is unknown, not a plain number.
  for (const [key, value] of Object.entries(spec.constants ?? {})) {
    const unit = spec.constantMetadata?.[key]?.unit
    if (unit) withUnit(key, value, unit)
    else unknown.add(key)
  }
  const defaults = defaultInputs(spec)
  for (const input of spec.inputs) withUnit(input.key, defaults[input.key] ?? 1, input.unit)

  for (const { out, node, symbols } of formulas) {
    const declared = parseUnit(out.unit)
    if (declared === null || symbols.some((s) => unknown.has(s))) {
      unknown.add(out.key)
      continue
    }
    let value: unknown
    try {
      value = limitedEvaluate(out.expr, scope)
    } catch (e) {
      // Adding or comparing quantities of different kinds; other failures are not about units.
      if (/Units do not match/i.test((e as Error).message))
        issues.push({
          type: 'units',
          key: out.key,
          label: out.label,
          expected: out.unit ?? null,
          actual: null,
        })
      unknown.add(out.key)
      continue
    }
    const isUnit = math.isUnit(value)
    if (!isUnit && typeof value !== 'number') {
      unknown.add(out.key)
      continue
    }
    const actual = isUnit ? (value as math.Unit).dimensions : NO_DIMENSIONS
    const expected = declared === undefined ? NO_DIMENSIONS : declared.dimensions
    if (!sameDimensions(actual, expected)) {
      issues.push({
        type: 'units',
        key: out.key,
        label: out.label,
        expected: out.unit ?? null,
        actual:
          isUnit && !dimensionless(value as math.Unit) ? (value as math.Unit).toSI().formatUnits() : '1',
      })
    } else if (out.unit) {
      const target = unitScale(declared)
      const source = target === undefined ? undefined : formulaScale(node, scales)
      if (source !== undefined && target !== undefined) {
        const factor = source / target
        if (Math.abs(factor - 1) < 1e-9) scales.set(out.key, target)
        else if (Number.isFinite(factor) && factor > 0)
          issues.push({
            type: 'scale',
            key: out.key,
            label: out.label,
            unit: out.unit,
            factor: Number(factor.toPrecision(10)),
          })
      }
    }
    scope.set(out.key, value)
  }
  return issues
}
