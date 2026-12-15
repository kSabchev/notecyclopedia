import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pendingOf, pendingWarning } from './pending-migrations'

const entries = [
  { tag: '0000_init', when: 100 },
  { tag: '0001_pages', when: 200 },
  { tag: '0002_quiz', when: 300 },
]

test('pending migrations: those newer than the last one applied, as drizzle decides', () => {
  assert.deepEqual(pendingOf(entries, 300), [])
  assert.deepEqual(pendingOf(entries, 200), ['0002_quiz'])
  assert.deepEqual(pendingOf(entries, null), ['0000_init', '0001_pages', '0002_quiz'], 'An empty database')
})

test('the warning names the missing migrations and what to run', () => {
  assert.equal(pendingWarning([]), null)
  assert.equal(
    pendingWarning(['0002_quiz']),
    'The database is missing 1 migration(s): 0002_quiz. Run `pnpm db:migrate`, then restart.',
  )
  const many = Array.from({ length: 7 }, (_, i) => `000${i}_x`)
  assert.match(pendingWarning(many) ?? '', /missing 7 migration\(s\): 0000_x, .*0004_x and 2 more\./)
})
