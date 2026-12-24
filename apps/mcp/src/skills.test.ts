import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { calculatorSpecSchema, runCalculator } from '@nc/calc'
import { checkCalculator } from '@nc/shared'
import { planFileSchema } from '@nc/study'

// The Claude skills in /skills teach Claude the app's formats. Their examples must pass the app's own checks, so a
// change to a format that would make a skill teach something wrong fails here.

const root = path.resolve(import.meta.dirname, '../../../skills')
const skills = readdirSync(root, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => ({ name: d.name, text: readFileSync(path.join(root, d.name, 'SKILL.md'), 'utf8') }))

const frontmatter = (text: string) => {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? ''
  return Object.fromEntries(
    block.split(/\r?\n/).map((line) => {
      const at = line.indexOf(':')
      return [line.slice(0, at).trim(), line.slice(at + 1).trim()]
    }),
  ) as Record<string, string>
}
const jsonBlocks = (text: string) =>
  [...text.matchAll(/```json\r?\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1] as string) as unknown)
const skill = (name: string) => {
  const found = skills.find((s) => s.name === name)
  assert.ok(found, `skills/${name}/SKILL.md is missing`)
  return found.text
}

test('every skill has a valid name and a description that says when to use it', () => {
  assert.deepEqual(skills.map((s) => s.name).sort(), [
    'notecyclopedia-calculators',
    'notecyclopedia-exam-plans',
    'notecyclopedia-math-style',
  ])
  for (const { name, text } of skills) {
    const meta = frontmatter(text)
    assert.equal(meta.name, name, `${name}: the name must match the folder`)
    assert.match(name, /^[a-z0-9-]{1,64}$/)
    assert.ok(
      meta.description && meta.description.length <= 1024,
      `${name}: description of 1 to 1024 characters`,
    )
    assert.doesNotMatch(meta.description, /[<>]/, `${name}: no angle brackets in the description`)
    assert.match(meta.description, /\bUse (when|whenever)\b/, `${name}: the description says when to use it`)
  }
})

test("the calculator skill's example is a spec the app accepts, runs and finds no problem in", () => {
  const [example] = jsonBlocks(skill('notecyclopedia-calculators'))
  const parsed = calculatorSpecSchema.safeParse(example)
  assert.ok(parsed.success, parsed.success ? '' : parsed.error.message)
  const run = runCalculator(parsed.data, [])
  assert.ok(run.ok, run.ok ? '' : run.error)
  // A 400 km orbit: 7.669 km/s.
  assert.match(run.text, /^v = sqrt\(mu \/ r\) = .* = 7\.669 km\/s$/m)
  assert.deepEqual(checkCalculator(parsed.data), [])
})

test("the exam plan skill's example is a plan file the app imports, with tasks only on study days", () => {
  const [example] = jsonBlocks(skill('notecyclopedia-exam-plans'))
  const parsed = planFileSchema.safeParse(example)
  assert.ok(parsed.success, parsed.success ? '' : parsed.error.message)
  for (const day of parsed.data.days) {
    assert.ok(day.date < parsed.data.examDate, `${day.date} is before the exam`)
    const weekday = new Date(`${day.date}T00:00:00Z`).getUTCDay()
    assert.ok(parsed.data.studyWeekdays.includes(weekday), `${day.date} is a study day`)
  }
})

test('the math style skill teaches the same rules as the prompts the app sends Claude', () => {
  const text = skill('notecyclopedia-math-style')
  for (const rule of ['\\text{esc}', '\\cdot', '\\displaystyle', '$$v = \\sqrt{\\frac{\\mu}{r}}$$'])
    assert.ok(text.includes(rule), `mentions ${rule}`)
})
