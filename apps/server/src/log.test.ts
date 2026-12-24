import assert from 'node:assert/strict'
import { test } from 'node:test'
import { errorFields, logLine, withoutQuotes } from './log'

test('a line is JSON in production and readable otherwise', () => {
  const at = new Date('2026-12-24T10:00:00Z')
  assert.deepEqual(
    JSON.parse(logLine('error', 'request failed', { route: '/api/pages/:id', ms: 12 }, true, at)),
    {
      time: '2026-12-24T10:00:00.000Z',
      level: 'error',
      event: 'request failed',
      route: '/api/pages/:id',
      ms: 12,
    },
  )
  assert.equal(
    logLine('warn', 'embedding failed', { status: 500, code: undefined, stack: '  at x' }, false, at),
    'WARN embedding failed status=500\n  at x',
  )
})

test('a database error is logged without its query or values', () => {
  const secret = 'The student wrote this note'
  const cause = Object.assign(new Error(`duplicate key: ${secret}`), {
    code: '23505',
    severity: 'ERROR',
    table: 'pages',
    constraint: 'pages_pkey',
    detail: `Key (title)=(${secret}) already exists.`,
  })
  const wrapped = Object.assign(new Error(`Failed query: insert into pages\nparams: ${secret}`, { cause }), {
    query: 'insert into pages',
    params: [secret],
  })
  for (const error of [cause, wrapped]) {
    const fields = errorFields(error)
    assert.deepEqual([fields.code, fields.table, fields.constraint], ['23505', 'pages', 'pages_pkey'])
    assert.doesNotMatch(JSON.stringify(fields), /student wrote/)
  }
})

test('quoted text and long messages are cut from other errors', () => {
  const error = new SyntaxError(`Unexpected token 'К', "Кеплер and my notes" is not valid JSON`)
  const fields = errorFields(error)
  assert.equal(fields.error, 'SyntaxError')
  assert.equal(fields.message, 'Unexpected token "…", "…" is not valid JSON')
  assert.match(String(fields.stack), /at /)
  assert.doesNotMatch(JSON.stringify(fields), /Кеплер/)
  assert.equal(withoutQuotes('x'.repeat(1000)).length, 300)
  assert.deepEqual(errorFields('just text a caller threw'), { error: 'string' })
})
