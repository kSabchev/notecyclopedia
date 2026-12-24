// Checks which package may import which (part of `pnpm lint`). Each package lists its dependencies in its package.json
// and pnpm links only those; this also keeps the lists themselves to the layers below, and stops imports that reach
// into another package's files. Last, query keys of the web app belong in its factory. See docs/development.md#packages.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')

/** Every package and the @nc packages it may use. Only add a line here on purpose. */
const ALLOWED = {
  format: [],
  orbit: [],
  study: [],
  calc: ['format'],
  doc: ['format'],
  'orbit-view': ['format', 'orbit'],
  shared: ['calc', 'doc', 'format', 'orbit', 'study'],
}
/** General code, which must not know any subject: only the packs themselves and the lists of packs name them. */
const PACK_LISTS = new Set(['packs/index.ts', 'packs/runtime.ts', 'index.ts', 'widget.ts'])

const files = (dir) =>
  readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((f) => f.isFile() && /\.tsx?$/.test(f.name))
    .map((f) => path.join(f.parentPath, f.name))
const problems = []

for (const name of readdirSync(path.join(root, 'packages'))) {
  const allowed = ALLOWED[name]
  if (!allowed) {
    problems.push(`packages/${name} is not listed in scripts/check-boundaries.mjs`)
    continue
  }
  const dir = path.join(root, 'packages', name)
  const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'))
  if (pkg.sideEffects !== false)
    problems.push(
      `packages/${name}: "sideEffects": false is missing, so the web app would download all of it`,
    )
  const declared = { ...pkg.dependencies, ...pkg.devDependencies, ...pkg.peerDependencies }
  for (const dep of Object.keys(declared))
    if (dep.startsWith('@nc/') && !allowed.includes(dep.slice(4)))
      problems.push(`packages/${name}/package.json depends on ${dep}`)
  for (const file of files(path.join(dir, 'src'))) {
    const source = readFileSync(file, 'utf8')
    const inside = path.relative(path.join(dir, 'src'), file).replaceAll('\\', '/')
    for (const [, target] of source.matchAll(/(?:from|import\()\s*'([^']+)'/g)) {
      const where = `packages/${name}/src/${inside}: imports '${target}'`
      if (target.startsWith('@nc/') && !allowed.includes(target.slice(4))) problems.push(where)
      if (
        target.startsWith('.') &&
        path.relative(dir, path.resolve(path.dirname(file), target)).startsWith('..')
      )
        problems.push(where)
      if (
        name === 'shared' &&
        !inside.startsWith('packs/') &&
        !inside.includes('.test.') &&
        !PACK_LISTS.has(inside) &&
        (/^@nc\/orbit/.test(target) || /packs\/\w+/.test(target))
      )
        if (!/packs\/(runtime|pack)$/.test(target))
          problems.push(`${where}: only subject packs know their field`)
    }
  }
}
for (const app of readdirSync(path.join(root, 'apps')))
  for (const file of files(path.join(root, 'apps', app, 'src')))
    for (const [, target] of readFileSync(file, 'utf8').matchAll(/(?:from|import\()\s*'([^']+)'/g))
      if (/packages\/|^@nc\/[\w-]+\//.test(target))
        problems.push(`${path.relative(root, file)}: import '${target}' through the package's index`)

// Every query key of the web app is in one factory, so a change refreshes what it should.
const web = path.join(root, 'apps/web/src')
for (const file of files(web)) {
  if (file.endsWith('queryKeys.ts')) continue
  for (const [line] of readFileSync(file, 'utf8').matchAll(
    /queryKey:\s*\[|Quer(?:y|ies)Data(?:<[^(]*>)?\(\s*\[/g,
  ))
    problems.push(`${path.relative(root, file)}: write the key of \`${line.trim()}…\` in lib/queryKeys.ts`)
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log('Package boundaries hold, and query keys are in one place.')
