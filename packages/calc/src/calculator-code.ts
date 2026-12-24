import type { MathNode } from 'mathjs'
import { limitedParse } from './calculator-math'

/**
 * What a formula means, once. Each operator and function is defined here with how to run it and how to write it in
 * JavaScript (the HTML export), Python and Excel. The app runs these definitions; math.js only parses a formula and
 * checks its units. `formula-parity.test.ts` runs all of them and compares the results.
 *
 * Where languages disagree, this is the meaning:
 * - comparisons, `floor`, `ceil` and `%` ignore differences below 1e-12 of the values (0.1 + 0.2 == 0.3);
 * - `round` goes by the decimal digits, halves away from zero (1.005 to 2 decimals is 1.01);
 * - `%` has the sign of the divisor (-7 % 3 is 2), and dividing by zero fails;
 * - a negative number to a fractional power fails, as do other results that are not real numbers, and a formula fails
 *   when any part of it does (a comparison with a failed part is not false);
 * - `and`, `or`, `xor` and `not` give true or false, never one of their operands;
 * - `deg` is the number pi/180, so `30 deg` is 0.5236 and `atan(1) / deg` is 45.
 */

type Value = number | boolean
type Run = (scope: Scope) => Value
export type Scope = Map<string, Value>
export type Target = 'py' | 'js' | 'excel'

const TOLERANCE = 1e-12
const near = (a: number, b: number) =>
  a === b || Math.abs(a - b) <= TOLERANCE * Math.max(Math.abs(a), Math.abs(b))
const floor = (x: number) => Math.floor(x + Math.abs(x) * TOLERANCE)

function round(x: number, decimals = 0): number {
  const n = Math.trunc(decimals)
  // Past the digits a number holds there is nothing to round.
  if (!Number.isFinite(x) || Math.abs(x) * 10 ** n >= 1e15) return x
  const [digits, exponent = '0'] = String(Math.abs(x)).split('e')
  return Math.sign(x) * Number(`${Math.round(Number(`${digits}e${Number(exponent) + n}`))}e${-n}`)
}

/** Helpers written into an export when its formulas use them. Keys cannot start with `_`, so the names are free. */
const HELPERS: Record<'js' | 'py', Record<string, string>> = {
  js: {
    _near:
      'function _near(a, b) { return a === b || Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b)); }',
    _ok: "function _ok(x) { if (!Number.isFinite(x)) throw new Error('No result'); return x; }",
    _less: 'function _less(a, b) { return a < b && !_near(a, b); }',
    _atMost: 'function _atMost(a, b) { return a <= b || _near(a, b); }',
    _floor: 'function _floor(x) { return Math.floor(x + Math.abs(x) * 1e-12); }',
    _round: `function _round(x, n) {
  n = Math.trunc(n);
  if (!Number.isFinite(x) || Math.abs(x) * 10 ** n >= 1e15) return x;
  const p = String(Math.abs(x)).split('e');
  return Math.sign(x) * Number(Math.round(Number(p[0] + 'e' + (Number(p[1] || 0) + n))) + 'e' + -n);
}`,
  },
  py: {
    _near: 'def _near(a, b):\n    return a == b or abs(a - b) <= 1e-12 * max(abs(a), abs(b))',
    _less: 'def _less(a, b):\n    return a < b and not _near(a, b)',
    _atMost: 'def _atMost(a, b):\n    return a <= b or _near(a, b)',
    _floor: 'def _floor(x):\n    return math.floor(x + abs(x) * 1e-12)',
    _round: `def _round(x, n):
    n = math.trunc(n)
    if abs(x) * 10 ** n >= 1e15:
        return x
    digits = decimal.Decimal(repr(float(x)))
    return float(digits.quantize(decimal.Decimal(1).scaleb(-n), rounding=decimal.ROUND_HALF_UP))`,
  },
}
const NEEDS: Record<string, string[]> = { _less: ['_near'], _atMost: ['_near'] }

/** The definitions of the helpers that `code` uses, in the order they are needed. */
export function formulaHelpers(code: string, target: 'js' | 'py'): string[] {
  const used = new Set(Object.keys(HELPERS[target]).filter((name) => code.includes(`${name}(`)))
  for (const name of [...used]) for (const need of NEEDS[name] ?? []) used.add(need)
  return Object.entries(HELPERS[target])
    .filter(([name]) => used.has(name))
    .map(([, source]) => source)
}

interface Definition {
  /** Fewest and most arguments. */
  args: [number, number]
  run: (...values: number[]) => Value
  js: (...args: string[]) => string
  py: (...args: string[]) => string
  excel: (...args: string[]) => string
}

/** A function with the same name in every language, up to spelling. */
const plain = (run: (x: number) => number, name: string, canFail = false): Definition => ({
  args: [1, 1],
  run,
  js: (x) => (canFail ? `_ok(Math.${name}(${x}))` : `Math.${name}(${x})`),
  py: (x) => (name === 'abs' ? `abs(${x})` : `math.${name}(${x})`),
  excel: (x) => `${name.toUpperCase()}(${x})`,
})
const extreme = (run: (...x: number[]) => number, name: 'min' | 'max'): Definition => ({
  args: [1, Number.POSITIVE_INFINITY],
  run,
  js: (...x) => `Math.${name}(${x.join(', ')})`,
  // Python's min and max of one number is an error.
  py: (...x) => (x.length === 1 ? `(${x[0]})` : `${name}(${x.join(', ')})`),
  excel: (...x) => `${name.toUpperCase()}(${x.join(',')})`,
})

const FUNCTIONS: Record<string, Definition> = {
  sin: plain(Math.sin, 'sin'),
  cos: plain(Math.cos, 'cos'),
  tan: plain(Math.tan, 'tan'),
  asin: plain(Math.asin, 'asin', true),
  acos: plain(Math.acos, 'acos', true),
  atan: plain(Math.atan, 'atan'),
  sinh: plain(Math.sinh, 'sinh', true),
  cosh: plain(Math.cosh, 'cosh', true),
  tanh: plain(Math.tanh, 'tanh'),
  sqrt: plain(Math.sqrt, 'sqrt', true),
  exp: plain(Math.exp, 'exp', true),
  log10: plain(Math.log10, 'log10', true),
  abs: plain(Math.abs, 'abs'),
  min: extreme(Math.min, 'min'),
  max: extreme(Math.max, 'max'),
  atan2: {
    args: [2, 2],
    run: Math.atan2,
    js: (y, x) => `Math.atan2(${y}, ${x})`,
    py: (y, x) => `math.atan2(${y}, ${x})`,
    // Excel takes x first.
    excel: (y, x) => `ATAN2(${x},${y})`,
  },
  log: {
    args: [1, 2],
    run: (x, base) => (base === undefined ? Math.log(x) : Math.log(x) / Math.log(base)),
    js: (x, base) => (base === undefined ? `_ok(Math.log(${x}))` : `_ok(Math.log(${x}) / Math.log(${base}))`),
    py: (x, base) => (base === undefined ? `math.log(${x})` : `math.log(${x}, ${base})`),
    excel: (x, base) => (base === undefined ? `LN(${x})` : `LOG(${x},${base})`),
  },
  sign: {
    args: [1, 1],
    run: Math.sign,
    js: (x) => `Math.sign(${x})`,
    py: (x) => `(1 if ${x} > 0 else (-1 if ${x} < 0 else 0))`,
    excel: (x) => `SIGN(${x})`,
  },
  floor: {
    args: [1, 1],
    run: floor,
    js: (x) => `_floor(${x})`,
    py: (x) => `_floor(${x})`,
    excel: (x) => `INT(${x}+ABS(${x})*1E-12)`,
  },
  ceil: {
    args: [1, 1],
    run: (x) => -floor(-x),
    js: (x) => `(-_floor(-${x}))`,
    py: (x) => `(-_floor(-${x}))`,
    excel: (x) => `(-INT(ABS(${x})*1E-12-${x}))`,
  },
  round: {
    args: [1, 2],
    run: round,
    js: (x, n = '0') => `_round(${x}, ${n})`,
    py: (x, n = '0') => `_round(${x}, ${n})`,
    excel: (x, n = '0') => `ROUND(${x},${n})`,
  },
}

const infix = (
  run: Definition['run'],
  symbol: string,
  other: Partial<Pick<Definition, 'js' | 'py' | 'excel'>> = {},
): Definition => ({
  args: [2, 2],
  run,
  js: (a, b) => `(${a} ${symbol} ${b})`,
  py: (a, b) => `(${a} ${symbol} ${b})`,
  excel: (a, b) => `(${a}${symbol}${b})`,
  ...other,
})
const both = (write: (...args: string[]) => string) => ({ js: write, py: write })
const less = (a: number, b: number) => a < b && !near(a, b)
const atMost = (a: number, b: number) => a <= b || near(a, b)

const multiply = infix((a, b) => a * b, '*')
const divide = infix((a, b) => a / b, '/', { js: (a, b) => `_ok(${a} / ${b})` })
const modulo = infix((a, b) => a - b * floor(a / b), '%', {
  js: (a, b) => `(${a} - ${b} * _floor(_ok(${a} / ${b})))`,
  py: (a, b) => `(${a} - ${b} * _floor(${a} / ${b}))`,
  excel: (a, b) => `(${a}-${b}*INT((${a}/${b})+ABS(${a}/${b})*1E-12))`,
})
/** By the name math.js gives the operator. `pow` is written apart: it depends on its exponent. */
const OPERATORS: Record<string, Definition> = {
  add: infix((a, b) => a + b, '+'),
  subtract: infix((a, b) => a - b, '-'),
  multiply,
  dotMultiply: multiply,
  divide,
  dotDivide: divide,
  mod: modulo,
  smaller: infix(
    less,
    '<',
    both((a, b) => `_less(${a}, ${b})`),
  ),
  smallerEq: infix(
    atMost,
    '<=',
    both((a, b) => `_atMost(${a}, ${b})`),
  ),
  larger: infix(
    (a, b) => less(b, a),
    '>',
    both((a, b) => `_less(${b}, ${a})`),
  ),
  largerEq: infix(
    (a, b) => atMost(b, a),
    '>=',
    both((a, b) => `_atMost(${b}, ${a})`),
  ),
  equal: infix(
    near,
    '=',
    both((a, b) => `_near(${a}, ${b})`),
  ),
  unequal: infix((a, b) => !near(a, b), '<>', {
    js: (a, b) => `(!_near(${a}, ${b}))`,
    py: (a, b) => `(not _near(${a}, ${b}))`,
  }),
  and: infix((a, b) => Boolean(a) && Boolean(b), 'and', {
    js: (a, b) => `(Boolean(${a}) && Boolean(${b}))`,
    py: (a, b) => `(bool(${a}) and bool(${b}))`,
    excel: (a, b) => `AND(${a},${b})`,
  }),
  or: infix((a, b) => Boolean(a) || Boolean(b), 'or', {
    js: (a, b) => `(Boolean(${a}) || Boolean(${b}))`,
    py: (a, b) => `(bool(${a}) or bool(${b}))`,
    excel: (a, b) => `OR(${a},${b})`,
  }),
  xor: infix((a, b) => Boolean(a) !== Boolean(b), 'xor', {
    js: (a, b) => `(Boolean(${a}) !== Boolean(${b}))`,
    py: (a, b) => `(bool(${a}) != bool(${b}))`,
    // Excel's own XOR needs a special prefix in the file, or it shows #NAME?.
    excel: (a, b) => `(NOT(${a})<>NOT(${b}))`,
  }),
  unaryMinus: {
    args: [1, 1],
    run: (x) => -x,
    ...both((x) => `(-${x})`),
    // Every operation is parenthesised: Excel's unary minus binds tighter than ^ (-2^2 is 4 in Excel).
    excel: (x) => `(-${x})`,
  },
  unaryPlus: { args: [1, 1], run: (x) => +x, ...both((x) => `(+${x})`), excel: (x) => `(${x})` },
  not: {
    args: [1, 1],
    run: (x) => !x,
    js: (x) => `(!${x})`,
    py: (x) => `(not ${x})`,
    excel: (x) => `NOT(${x})`,
  },
}

const SYMBOLS: Record<string, { value: number } & Record<Target, string>> = {
  pi: { value: Math.PI, js: 'Math.PI', py: 'math.pi', excel: 'PI()' },
  e: { value: Math.E, js: 'Math.E', py: 'math.e', excel: 'EXP(1)' },
  deg: { value: Math.PI / 180, js: '(Math.PI / 180)', py: '(math.pi / 180)', excel: '(PI()/180)' },
}

type AnyNode = MathNode & {
  value: unknown
  name: string
  op: string
  fn: string | { name: string }
  args: MathNode[]
  content: MathNode
  condition: MathNode
  trueExpr: MathNode
  falseExpr: MathNode
}

/** The definition behind an operator or function node, after checking how many arguments it has. */
function definitionOf(node: AnyNode): Definition {
  if (node.type === 'OperatorNode') {
    const found = OPERATORS[node.fn as string]
    if (!found || node.args.length !== found.args[0])
      throw new Error(`Operator "${node.op}" is not supported`)
    return found
  }
  const { name } = node.fn as { name: string }
  const found = Object.hasOwn(FUNCTIONS, name) ? FUNCTIONS[name] : undefined
  if (!found) throw new Error(`Function "${name}" is not supported in export`)
  const [fewest, most] = found.args
  if (node.args.length < fewest || node.args.length > most) {
    const count =
      most === Number.POSITIVE_INFINITY
        ? `at least ${fewest}`
        : most > fewest
          ? `${fewest} or ${most}`
          : fewest
    throw new Error(`Function "${name}" expects ${count} argument${most === 1 ? '' : 's'}`)
  }
  return found
}

const isPower = (node: AnyNode) =>
  node.type === 'OperatorNode' && (node.fn === 'pow' || node.fn === 'dotPow') && node.args.length === 2

// ---------- Running ----------

/** A result, unless it is not a real number: then the whole formula has none. */
function real(value: Value): Value {
  if (typeof value === 'number' && !Number.isFinite(value)) throw new NotFinite()
  return value
}
/** A part of a formula has no finite value: a division by zero, the root of a negative number. */
export class NotFinite extends Error {}

function build(plainNode: MathNode): Run {
  const node = plainNode as AnyNode
  switch (node.type as string) {
    case 'ConstantNode': {
      const value = node.value as Value
      if (typeof value !== 'number' && typeof value !== 'boolean')
        throw new Error('Only numbers are supported in formulas')
      return () => value
    }
    case 'SymbolNode': {
      const { name } = node
      const fallback = Object.hasOwn(SYMBOLS, name) ? SYMBOLS[name]?.value : undefined
      return (scope) => {
        const value = scope.get(name) ?? fallback
        if (value === undefined) throw new Error(`Unknown symbol "${name}"`)
        return value
      }
    }
    case 'ParenthesisNode':
      return build(node.content)
    case 'ConditionalNode': {
      const condition = build(node.condition)
      const yes = build(node.trueExpr)
      const no = build(node.falseExpr)
      return (scope) => (condition(scope) ? yes(scope) : no(scope))
    }
    case 'OperatorNode':
    case 'FunctionNode': {
      const args = node.args.map(build)
      const run = isPower(node) ? (a: number, b: number) => a ** b : definitionOf(node).run
      const apply = run as (...values: number[]) => Value
      const [first, second] = args as [Run, Run]
      if (args.length === 1) return (scope) => real(apply(Number(first(scope))))
      if (args.length === 2) return (scope) => real(apply(Number(first(scope)), Number(second(scope))))
      return (scope) => real(apply(...args.map((arg) => Number(arg(scope)))))
    }
    default:
      throw new Error(`Unsupported expression part: ${node.type}`)
  }
}

/** Formulas already compiled: a plot runs the same few hundreds of times. Emptied when it grows past `MAX_KEPT`. */
const kept = new Map<string, Run>()
const MAX_KEPT = 1000

/** A formula ready to run. Throws on a formula the exports cannot write either. */
export function compileFormula(expr: string): Run {
  let run = kept.get(expr)
  if (!run) {
    run = build(limitedParse(expr))
    if (kept.size >= MAX_KEPT) kept.clear()
    kept.set(expr, run)
  }
  return run
}

// ---------- Writing ----------

/** The number an exponent always is, or null when it depends on a value. */
function fixedNumber(node: MathNode, isKey: (name: string) => boolean): number | null {
  let fixed = true
  node.traverse((n: MathNode) => {
    if (n.type === 'SymbolNode' && isKey((n as AnyNode).name)) fixed = false
  })
  if (!fixed) return null
  const value = build(node)(new Map())
  return typeof value === 'number' ? value : null
}

function writePower(base: string, exponent: string, fixed: number | null, target: Target): string {
  if (target === 'js') return `_ok(${base} ** ${exponent})`
  const whole = fixed !== null && Number.isInteger(fixed)
  // Python's ** gives a complex number for a negative base and a fractional exponent; math.pow fails, as the app does.
  if (target === 'py')
    return whole && Math.abs(fixed) <= 64 ? `(${base} ** ${exponent})` : `math.pow(${base}, ${exponent})`
  if (whole) return `(${base}^${exponent})`
  // Excel gives the real cube root of -8; through the square root it fails for a negative base.
  if (fixed === 0.5) return `SQRT(${base})`
  if (fixed !== null) return `(SQRT(${base})^(2*${exponent}))`
  const odd = `AND(${base}<0,${exponent}<>INT(${exponent}))`
  return `IF(${odd},SQRT(-1),IF(AND(${base}=0,${exponent}=0),1,${base}^${exponent}))`
}

function write(plainNode: MathNode, target: Target, nameOf: (key: string) => string | undefined): string {
  const node = plainNode as AnyNode
  const sub = (n: MathNode) => write(n, target, nameOf)
  switch (node.type as string) {
    case 'ConstantNode': {
      const { value } = node
      if (typeof value === 'boolean') {
        const word = String(value)
        if (target === 'js') return word
        return target === 'excel' ? word.toUpperCase() : `${word[0]?.toUpperCase()}${word.slice(1)}`
      }
      if (typeof value !== 'number') throw new Error('Only numbers are supported in formulas')
      return String(value)
    }
    case 'SymbolNode': {
      const known = nameOf(node.name)
      if (known) return known
      const symbol = Object.hasOwn(SYMBOLS, node.name) ? SYMBOLS[node.name] : undefined
      if (!symbol) throw new Error(`Unknown symbol "${node.name}"`)
      return symbol[target]
    }
    case 'ParenthesisNode':
      return `(${sub(node.content)})`
    case 'ConditionalNode': {
      const [condition, yes, no] = [sub(node.condition), sub(node.trueExpr), sub(node.falseExpr)]
      if (target === 'js') return `(${condition} ? ${yes} : ${no})`
      return target === 'py' ? `(${yes} if ${condition} else ${no})` : `IF(${condition},${yes},${no})`
    }
    case 'OperatorNode':
    case 'FunctionNode': {
      if (isPower(node)) {
        const [base, exponent] = node.args as [MathNode, MathNode]
        const fixed = fixedNumber(exponent, (name) => nameOf(name) !== undefined)
        return writePower(sub(base), sub(exponent), fixed, target)
      }
      return definitionOf(node)[target](...node.args.map(sub))
    }
    default:
      throw new Error(`Unsupported expression part: ${node.type}`)
  }
}

/**
 * A formula written in Python or JavaScript, with the helpers of `formulaHelpers`. `known` holds the keys it can use,
 * mapped to their names in the code when those differ.
 */
export function compileExpr(
  expr: string,
  target: 'py' | 'js',
  known: Set<string> | Map<string, string>,
): string {
  const nameOf =
    known instanceof Map
      ? (key: string) => known.get(key)
      : (key: string) => (known.has(key) ? key : undefined)
  return write(limitedParse(expr), target, nameOf)
}

/** An Excel formula (without the leading =) for `expr`, with keys replaced by cell references from `ref`. */
export function compileExcel(expr: string, ref: (key: string) => string | undefined): string {
  return write(limitedParse(expr), 'excel', ref)
}

const RESERVED: Record<'js' | 'py', Set<string>> = {
  py: new Set(
    'False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield abs bool decimal dict float math max min repr'.split(
      ' ',
    ),
  ),
  js: new Set(
    'Boolean Math Number String arguments await break case catch class const continue debugger default delete do else enum eval export extends false finally for function if implements import in instanceof interface let new null package private protected public return static super switch this throw true try typeof undefined var void while with yield'.split(
      ' ',
    ),
  ),
}

/** Names for keys in exported code: the key itself, or with `_` after it when the language keeps that word. */
export function codeNames(keys: string[], target: 'js' | 'py'): Map<string, string> {
  const taken = new Set(keys)
  return new Map(
    keys.map((key) => {
      let name = key
      while (RESERVED[target].has(name) || (name !== key && taken.has(name))) name += '_'
      return [key, name]
    }),
  )
}
