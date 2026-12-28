import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/**
 * The API contract between the web app and the server. The types the web app gives to `get<T>()` and `request<T>()` in
 * `apps/web/src/lib/api.ts` are the contract; here they are read with the TypeScript compiler, and every successful
 * answer in the integration tests is checked against them. So a route that renames, drops or retypes a field the web
 * app reads fails a test, without writing each response type a second time as a schema.
 *
 * Fields the web app does not declare are allowed: a server may send more than the web app uses.
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const client = path.join(root, 'apps/web/src/lib/api.ts')

/** A type, as far as JSON can show it. `ref` points into the contract's `types`, so types can refer to themselves. */
export type Shape =
  | { is: 'any' | 'string' | 'number' | 'boolean' | 'null' | 'nothing' }
  | { is: 'literal'; value: string | number | boolean }
  | { is: 'list'; of: Shape }
  | { is: 'union'; of: Shape[] }
  | { is: 'object'; fields: Record<string, { shape: Shape; optional: boolean }>; rest?: Shape }
  | { is: 'ref'; to: number }

export interface Contract {
  routes: { method: string; path: string; answer: Shape }[]
  types: Record<number, Shape>
}

/** Reads the contract from the web app's client. Takes a few seconds, so it is kept until the types change. */
async function readContract(): Promise<Contract> {
  const { default: ts } = await import('typescript')
  const config = ts.readConfigFile(path.join(root, 'apps/web/tsconfig.json'), ts.sys.readFile)
  const { options } = ts.parseJsonConfigFileContent(config.config, ts.sys, path.join(root, 'apps/web'))
  const program = ts.createProgram([client], options)
  const checker = program.getTypeChecker()
  const source = program.getSourceFile(client)
  if (!source) throw new Error(`Cannot read ${client}`)
  const types: Contract['types'] = {}
  const known = new Map<import('typescript').Type, number>()

  function shapeOf(type: import('typescript').Type): Shape {
    const has = (flag: number) => (type.flags & flag) !== 0
    if (has(ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return { is: 'any' }
    if (has(ts.TypeFlags.Null)) return { is: 'null' }
    if (has(ts.TypeFlags.Undefined | ts.TypeFlags.Void)) return { is: 'nothing' }
    if (type.isStringLiteral() || type.isNumberLiteral()) return { is: 'literal', value: type.value }
    if (has(ts.TypeFlags.BooleanLiteral))
      return { is: 'literal', value: checker.typeToString(type) === 'true' }
    if (has(ts.TypeFlags.StringLike)) return { is: 'string' }
    if (has(ts.TypeFlags.NumberLike)) return { is: 'number' }
    if (has(ts.TypeFlags.Boolean)) return { is: 'boolean' }
    if (type.isUnion()) return { is: 'union', of: type.types.map(shapeOf) }
    if (checker.isArrayType(type)) {
      const of = checker.getTypeArguments(type as import('typescript').TypeReference)[0]
      return { is: 'list', of: of ? shapeOf(of) : { is: 'any' } }
    }
    const seen = known.get(type)
    if (seen !== undefined) return { is: 'ref', to: seen }
    const id = known.size
    known.set(type, id)
    const rest = checker.getIndexInfoOfType(type, ts.IndexKind.String)
    const shape: Shape = { is: 'object', fields: {}, ...(rest && { rest: shapeOf(rest.type) }) }
    for (const field of checker.getPropertiesOfType(type))
      shape.fields[field.name] = {
        shape: shapeOf(checker.getTypeOfSymbol(field)),
        optional: (field.flags & ts.SymbolFlags.Optional) !== 0,
      }
    types[id] = shape
    return { is: 'ref', to: id }
  }

  const routes: Contract['routes'] = []
  /** `/pages/${id}/revisions${qs({ … })}` → `/pages/:/revisions`: values become `:`, queries are left out. */
  function pathOf(node: import('typescript').Expression): string | null {
    if (ts.isStringLiteralLike(node)) return node.text.split('?')[0] ?? null
    if (!ts.isTemplateExpression(node)) return null
    let text = node.head.text
    for (const span of node.templateSpans) {
      if (text.includes('?')) break
      text +=
        (ts.isIdentifier(span.expression) || ts.isPropertyAccessExpression(span.expression) ? ':' : '') +
        span.literal.text
    }
    return text.split('?')[0] ?? null
  }
  const visit = (node: import('typescript').Node) => {
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.typeArguments?.[0]) {
      const { text } = node.expression
      const [first, second] = node.arguments
      const url = text === 'get' ? first : text === 'request' ? second : undefined
      const method = text === 'get' ? 'GET' : first && ts.isStringLiteralLike(first) ? first.text : null
      const at = url && pathOf(url)
      // `get` itself calls `request<T>`: a type parameter, not an answer.
      const type = checker.getTypeFromTypeNode(node.typeArguments[0])
      if (at && method && !(type.flags & ts.TypeFlags.TypeParameter))
        routes.push({ method, path: at, answer: shapeOf(type) })
    }
    ts.forEachChild(node, visit)
  }
  visit(source)
  return { routes, types }
}

/** Everything the types can come from: the client and the packages. */
function sourceHash(): string {
  const hash = createHash('sha256').update(readFileSync(fileURLToPath(import.meta.url)))
  hash.update(readFileSync(client))
  for (const name of readdirSync(path.join(root, 'packages')).sort()) {
    const dir = path.join(root, 'packages', name, 'src')
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir, { recursive: true, encoding: 'utf8' }).sort())
      if (/\.tsx?$/.test(file) && !file.includes('.test.')) hash.update(readFileSync(path.join(dir, file)))
  }
  return hash.digest('hex').slice(0, 16)
}

let loaded: Promise<Contract> | undefined
export function loadContract(): Promise<Contract> {
  loaded ??= (async () => {
    // Every test file is its own process: the first one to need the contract writes it for the rest.
    const dir = path.join(root, 'node_modules/.cache/nc-contract')
    const file = path.join(dir, `${sourceHash()}.json`)
    if (existsSync(file)) return JSON.parse(readFileSync(file, 'utf8')) as Contract
    const contract = await readContract()
    mkdirSync(dir, { recursive: true })
    const draft = `${file}.${process.pid}`
    writeFileSync(draft, JSON.stringify(contract))
    try {
      renameSync(draft, file)
    } catch (error) {
      // Windows refuses the rename while another test file puts the same contract in place: theirs will do.
      if (!existsSync(file)) throw error
      rmSync(draft, { force: true })
    }
    return contract
  })()
  return loaded
}

const kindOf = (value: unknown) =>
  value === null ? 'null' : value === undefined ? 'nothing' : Array.isArray(value) ? 'a list' : typeof value

/** Where a value differs from its shape, as "days[0].date: a string expected, got null". */
export function differences(
  value: unknown,
  shape: Shape,
  types: Contract['types'],
  at = 'the answer',
): string[] {
  const wrong = (expected: string) => [`${at}: ${expected} expected, got ${kindOf(value)}`]
  switch (shape.is) {
    case 'any':
      return []
    case 'nothing':
      return value === undefined ? [] : wrong('nothing')
    case 'null':
      return value === null ? [] : wrong('null')
    case 'string':
    case 'number':
    case 'boolean':
      // biome-ignore lint/suspicious/useValidTypeof: the shape's name is a typeof result
      return typeof value === shape.is ? [] : wrong(`a ${shape.is}`)
    case 'literal':
      return value === shape.value
        ? []
        : [`${at}: ${JSON.stringify(shape.value)} expected, got ${JSON.stringify(value)}`]
    case 'list':
      if (!Array.isArray(value)) return wrong('a list')
      return value.flatMap((item, i) => differences(item, shape.of, types, `${at}[${i}]`))
    case 'ref':
      return differences(value, types[shape.to] as Shape, types, at)
    case 'union': {
      const tries = shape.of.map((option) => differences(value, option, types, at))
      if (tries.some((t) => !t.length)) return []
      // The option that fits best says most about what is wrong: one whose own kind matches.
      const inside = tries.filter((t) => t.every((problem) => !problem.startsWith(`${at}: `)))
      const best = inside.sort((a, b) => a.length - b.length)[0]
      if (best) return best
      const literals = shape.of.every((o) => o.is === 'literal' || o.is === 'null')
      return literals
        ? [`${at}: ${JSON.stringify(value)} is not one of the values the web app knows`]
        : wrong(`one of ${shape.of.length} types`)
    }
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return wrong('an object')
      const given = value as Record<string, unknown>
      const problems = Object.entries(shape.fields).flatMap(([key, field]) =>
        given[key] === undefined
          ? field.optional || differences(undefined, field.shape, types).length === 0
            ? []
            : [`${at}.${key} is missing`]
          : differences(given[key], field.shape, types, `${at}.${key}`),
      )
      if (shape.rest)
        for (const [key, item] of Object.entries(given))
          if (!(key in shape.fields)) problems.push(...differences(item, shape.rest, types, `${at}.${key}`))
      return problems
    }
  }
}

/** The web app's declaration for a request, or undefined when the web app does not make it (e.g. MCP-only routes). */
export function routeFor(contract: Contract, method: string, url: string) {
  const parts = url.split('?')[0]?.split('/') ?? []
  const matches = contract.routes.filter((route) => {
    const own = route.path.split('/')
    return (
      route.method === method &&
      own.length === parts.length &&
      own.every((p, i) => p === ':' || p === parts[i])
    )
  })
  // `/mock-exams/options` before `/mock-exams/:`.
  return matches.sort((a, b) => a.path.split(':').length - b.path.split(':').length)[0]
}

/** Fails when a successful answer is not what the web app expects of that route. */
export async function checkAnswer(method: string, endpoint: string, response: Response): Promise<void> {
  if (!response.ok) return
  const contract = await loadContract()
  const route = routeFor(contract, method, endpoint)
  if (!route) return
  let body: unknown
  if (response.status !== 204) {
    if (!response.headers.get('content-type')?.includes('json')) return
    body = await response.clone().json()
  }
  // A route the web app reads nothing from may still answer something.
  if (route.answer.is === 'nothing') return
  const problems = differences(body, route.answer, contract.types)
  if (problems.length)
    throw new Error(
      `${method} ${endpoint} does not answer what the web app expects (apps/web/src/lib/api.ts):\n${problems.slice(0, 10).join('\n')}`,
    )
}
