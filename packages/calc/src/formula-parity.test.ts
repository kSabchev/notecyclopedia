import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { type CalculatorSpec, evaluateCalculator } from './calculator'
import { exportHTML, exportPython } from './calculator-export'
import { seededRandom } from './calculator-practice'
import { calculatorWorkbook } from './calculator-xlsx'

/**
 * One meaning everywhere: a formula gives the same result in the app, the Python script, the HTML page and the Excel
 * workbook. The expected values are worked out by hand, not by any of them; `null` means there is no result. Python runs
 * where `python3` is installed and the workbook where LibreOffice is (it recalculates every cell: the workbook's
 * cached results are removed first); without them those comparisons are reported as skipped.
 */

const VALUES = { x: 2.5, y: -7, z: 0.1, k: 3, t: 30, n: 2, zero: 0 }

const REFERENCE: [formula: string, expected: number | null][] = [
  // Precedence.
  ['-x^2', -6.25],
  ['2^-n', 0.25],
  ['2^3^2', 512],
  ['-n^2 + 1', -3],
  ['1/2x', 1.25],
  ['x^2 k', 18.75],
  ['x - -k', 5.5],
  ['12 / k / n', 2],
  // % follows the divisor's sign, and nothing divides by zero.
  ['y % k', 2],
  ['k % y', -4],
  ['y mod k', 2],
  ['0.3 % z < 0.05 ? 1 : 0', 1],
  ['x % zero', null],
  ['x / zero', null],
  // Rounding noise does not decide a comparison, a floor or a ceiling.
  ['z + 0.2 == 0.3 ? 1 : 0', 1],
  ['z + 0.2 > 0.3 ? 1 : 0', 0],
  ['z + 0.2 <= 0.3 ? 1 : 0', 1],
  ['z + 0.2 != 0.3 ? 1 : 0', 0],
  ['1.0001 > 1 ? 1 : 0', 1],
  ['floor((z + 0.7) * 10)', 8],
  ['ceil(z * 3 * 10)', 3],
  ['floor(y / 2)', -4],
  ['ceil(y / 2)', -3],
  // Decimal digits, halves away from zero.
  ['round(x)', 3],
  ['round(-x)', -3],
  ['round(1.005, 2)', 1.01],
  ['round(2.675, 2)', 2.68],
  ['round(-1.005, 2)', -1.01],
  ['round(1234.5678, n)', 1234.57],
  ['round(2.5e-9, 9)', 3e-9],
  // Logic gives true or false, never an operand.
  ['(k and n) + 1', 2],
  ['(k or zero) + 1', 2],
  ['(not k) + 1', 1],
  ['(k xor n) + 1', 1],
  ['(k xor zero) + 1', 2],
  ['(x > 1) * 5', 5],
  ['(x > 1 and k > 9) ? 10 : 20', 20],
  // Powers and roots of negative numbers.
  ['y^2', 49],
  ['y^3', -343],
  ['y^k', -343],
  ['zero^zero', 1],
  ['x^0.5', 1.5811388300841898],
  ['x^1.5', 3.952847075210474],
  ['8^(1/3)', 2],
  ['(-8)^(1/3)', null],
  ['y^0.5', null],
  ['y^z', null],
  ['sqrt(y)', null],
  ['log(zero)', null],
  ['log(y)', null],
  ['asin(k)', null],
  // A part that fails fails the whole, also inside a comparison or a function that would hide it.
  ['sqrt(y) > 1 ? 1 : 2', null],
  ['1 / (x / zero)', null],
  ['atan(x / zero)', null],
  ['x / zero > 1 ? 1 : 2', null],
  // Angles: deg is pi/180.
  ['sin(t deg)', 0.5],
  ['cos(2 t deg)', 0.5],
  ['t deg', 0.5235987755982988],
  ['atan(1) / deg', 45],
  ['atan2(1, -1) / deg', 135],
  ['atan2(y, x) * 180 / pi', -70.3461759419467],
  // Functions.
  ['min(x)', 2.5],
  ['max(x, y, k)', 3],
  ['min(x, y, k)', -7],
  ['log(8, 2)', 3],
  ['log10(1000)', 3],
  ['log(e^2)', 2],
  ['sign(y) + sign(zero)', -1],
  ['abs(y)', 7],
  ['cosh(1) - sinh(1)', 0.36787944117144233],
  ['tanh(0.5)', 0.46211715726000974],
  ['5%', 0.05],
  ['1.5e10 x', 3.75e10],
  ['x .* k ./ n', 3.75],
]

const inputs = Object.entries(VALUES).map(([key, value]) => ({ key, label: key, default: value }))
const specOf = (formulas: string[]): CalculatorSpec => ({
  version: 1,
  name: 'Parity',
  inputs,
  outputs: formulas.map((expr, i) => ({ key: `r${i}`, label: `r${i}`, expr })),
})

type Results = (number | null)[]
const asResult = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

const inApp = (formulas: string[]): Results =>
  formulas.map((f) => {
    const result = evaluateCalculator(specOf([f]), VALUES)
    return result.ok ? (result.values.r0 as number) : null
  })

const inHtml = (formulas: string[]): Results =>
  formulas.map((f) => {
    const script = exportHTML(specOf([f]))
      .split('<script>')[1]
      ?.split('const ids =')[0]
    const calc = new Function(`${script}; return calc;`)() as (...v: number[]) => Record<string, unknown>
    return asResult(calc(...Object.values(VALUES)).r0)
  })

const dir = mkdtempSync(path.join(tmpdir(), 'nc-parity-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const has = (command: string, ...args: string[]) => {
  try {
    execFileSync(command, args, { stdio: 'ignore', timeout: 60_000 })
    return true
  } catch {
    return false
  }
}
const python = ['python3', 'python'].find((c) => has(c, '-c', 'import sys; assert sys.version_info[0] == 3'))
const office = has('soffice', '--version')

function inPython(formulas: string[]): Results {
  const file = path.join(dir, 'parity.py')
  const scripts = formulas.map((f) => exportPython(specOf([f])))
  writeFileSync(
    file,
    `import json, math
results = []
for source in json.loads(${JSON.stringify(JSON.stringify(scripts))}):
    scope = {}
    exec(source, scope)
    try:
        value = scope["parity"]()["r0"]
        ok = not isinstance(value, complex) and math.isfinite(value)
        results.append(float(value) if ok else None)
    except (ArithmeticError, ValueError):
        results.append(None)
print(json.dumps(results))
`,
  )
  return JSON.parse(execFileSync(python as string, [file], { encoding: 'utf8' }))
}

function inExcel(formulas: string[]): Results {
  const root = mkdtempSync(path.join(dir, 'book-'))
  for (const file of calculatorWorkbook(specOf(formulas))) {
    const target = path.join(root, 'zip', file.path)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, file.content.replace(/<\/f><v>[^<]*<\/v>/g, '</f>'))
  }
  execFileSync('sh', ['-c', 'cd zip && zip -qr ../parity.xlsx .'], { cwd: root })
  const filter = 'csv:Text - txt - csv (StarCalc):9,34,76,1,,0,false,false'
  execFileSync(
    'soffice',
    [`-env:UserInstallation=file://${dir}/profile`, '--headless', '--convert-to', filter, 'parity.xlsx'],
    { cwd: root, stdio: 'ignore', timeout: 120_000 },
  )
  const values = new Map(
    readFileSync(path.join(root, 'parity.csv'), 'utf8')
      .split('\n')
      .map((line) => line.split('\t').map((cell) => cell.replace(/^"|"$/g, '')))
      .map((cells) => [cells[3], cells[1]] as const),
  )
  return formulas.map((_, i) => {
    const text = values.get(`r${i}`)
    return text ? asResult(Number(text)) : null
  })
}

/** LibreOffice writes 15 significant digits. */
const same = (a: number | null, b: number | null) =>
  a === null || b === null ? a === b : Math.abs(a - b) <= 1e-11 * Math.max(1, Math.abs(a), Math.abs(b))
const differences = (formulas: string[], expected: Results, got: Results) =>
  formulas.flatMap((f, i) => {
    const [want, have] = [expected[i] ?? null, got[i] ?? null]
    return same(want, have) ? [] : [`${f}: expected ${want}, got ${have}`]
  })

/** Random formulas over every operator and function, kept to values of ordinary size. */
function randomFormulas(count: number, seed: number): string[] {
  const random = seededRandom(seed)
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)] as T
  const number = (depth: number): string => {
    if (depth === 0 || random() < 0.15)
      return pick([...Object.keys(VALUES), 'pi', 'e', '2', '0.5', '3', '1.25', '10'])
    const a = () => number(depth - 1)
    return pick([
      () => `(${a()} ${pick(['+', '-', '*', '/', '%'])} ${a()})`,
      () => `(${a()} ${pick(['+', '-', '*'])} ${a()})`,
      () => `-${a()}`,
      () => `(${a()})^${pick(['2', '3', '-1', '0.5', '(1/3)', 'n'])}`,
      () =>
        `${pick(['sin', 'cos', 'atan', 'tanh', 'abs', 'sign', 'floor', 'ceil', 'sqrt', 'log', 'round'])}(${a()})`,
      () => `round(${a()}, 2)`,
      () => `${pick(['min', 'max', 'atan2'])}(${a()}, ${a()})`,
      () => `(${truth(depth - 1)} ? ${a()} : ${a()})`,
      () => `sin(${a()} * deg)`,
    ])()
  }
  const truth = (depth: number): string =>
    depth === 0 || random() < 0.6
      ? `(${number(depth)} ${pick(['<', '<=', '>', '>=', '==', '!='])} ${number(depth)})`
      : `(${truth(depth - 1)} ${pick(['and', 'or', 'xor'])} ${truth(depth - 1)})`
  return Array.from({ length: count }, () => number(4))
}

describe('formulas mean the same everywhere', () => {
  const formulas = REFERENCE.map(([f]) => f)
  const expected = REFERENCE.map(([, value]) => value)
  const random = randomFormulas(400, 20261224)

  it('the app gives the values worked out by hand', () => {
    expect(differences(formulas, expected, inApp(formulas))).toEqual([])
  })
  it('so does the HTML page', () => {
    expect(differences(formulas, expected, inHtml(formulas))).toEqual([])
    expect(differences(random, inApp(random), inHtml(random))).toEqual([])
  })
  it.skipIf(!python)('so does the Python script', () => {
    expect(differences(formulas, expected, inPython(formulas))).toEqual([])
    expect(differences(random, inApp(random), inPython(random))).toEqual([])
  })
  it.skipIf(!office)(
    'so does the workbook',
    () => {
      expect(differences(formulas, expected, inExcel(formulas))).toEqual([])
      expect(differences(random, inApp(random), inExcel(random))).toEqual([])
    },
    180_000,
  )

  it('the random formulas are a real test: most have a result, and some do not', () => {
    const results = inApp(random)
    expect(results.filter((r) => r !== null).length).toBeGreaterThan(200)
    expect(results.filter((r) => r === null).length).toBeGreaterThan(20)
  })
})

describe('exports of awkward calculators', () => {
  const make = (o: Partial<CalculatorSpec>): CalculatorSpec => ({
    version: 1,
    name: 'Wave',
    inputs: [{ key: 'x', label: 'x', default: 2 }],
    outputs: [{ key: 'y', label: 'y', expr: 'x * 2' }],
    ...o,
  })
  const input = (key: string) => [{ key, label: key, default: 2 }]
  const output = (key: string, expr: string) => [{ key, label: 'Result', expr }]
  const CASES: [what: string, spec: CalculatorSpec, key: string, value: number][] = [
    ['LaTeX in the theory', make({ theory: 'With $\\nu$, $\\underline{x}$ and \\xi.' }), 'y', 4],
    ['a quote at the end of the name', make({ name: 'The "big" one"' }), 'y', 4],
    ['a name that starts with a digit', make({ name: '2-body' }), 'y', 4],
    ['a name that is a keyword', make({ name: 'Class' }), 'y', 4],
    ['a Cyrillic name', make({ name: 'Скорост' }), 'y', 4],
    ['a label over two lines', make({ outputs: [{ key: 'y', label: 'two\nlines', expr: 'x * 2' }] }), 'y', 4],
    [
      'keys that are keywords',
      make({ inputs: input('lambda'), outputs: output('class', 'lambda * 2') }),
      'class',
      4,
    ],
    [
      'keys that are JavaScript words',
      make({ inputs: input('new'), outputs: output('var', 'new * 2') }),
      'var',
      4,
    ],
    [
      'keys that hide a module',
      make({ inputs: input('math'), outputs: output('Math', 'sqrt(math * 2)') }),
      'Math',
      2,
    ],
  ]

  it.each(CASES)('HTML with %s', (_, spec, key, value) => {
    const script = exportHTML(spec).split('<script>')[1]?.split('const ids =')[0]
    const calc = new Function(`${script}; return calc;`)() as (x: number) => Record<string, number>
    expect(calc(2)).toEqual({ [key]: value })
  })
  it.skipIf(!python).each(CASES)('Python with %s', (_, spec, key, value) => {
    const file = path.join(dir, 'awkward.py')
    const source = exportPython(spec)
    const name = /^def ([a-z]\w*)\(/m.exec(source)?.[1]
    writeFileSync(file, `${source}\nprint(${name}()["${key}"])\n`)
    expect(Number(execFileSync(python as string, [file], { encoding: 'utf8' }))).toBe(value)
  })
  it('HTML shows nothing for steps after one that failed, as the app does', () => {
    const spec = make({
      outputs: [
        { key: 'a', label: 'a', expr: '1 / (x - 2)' },
        { key: 'b', label: 'b', expr: '1 / a' },
      ],
    })
    const script = exportHTML(spec).split('<script>')[1]?.split('const ids =')[0]
    const calc = new Function(`${script}; return calc;`)() as (x: number) => Record<string, number>
    expect(calc(2)).toEqual({})
    expect(evaluateCalculator(spec, { x: 2 }).ok).toBe(false)
  })
})
