import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Shape, checkAnswer, differences, loadContract, routeFor } from './contract'

const answer = (body: unknown, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
const course = {
  id: 'c1',
  name: 'Orbits',
  color: '#123456',
  description: null,
  role: 'owner',
  createdAt: '2026-01-01T00:00:00Z',
}

test('the contract is read from the web app’s client: every route, with its method', async () => {
  const contract = await loadContract()
  assert.ok(contract.routes.length > 100, `${contract.routes.length} routes`)
  assert.equal(routeFor(contract, 'GET', '/courses')?.answer.is, 'list')
  assert.equal(routeFor(contract, 'PUT', '/pages/p1/revisions/3'), undefined)
  // Values and queries in the address do not matter; a fixed word wins over a value.
  assert.equal(routeFor(contract, 'GET', '/pages/p1/revisions/3?x=1')?.path, '/pages/:/revisions/:')
  assert.equal(routeFor(contract, 'GET', '/mock-exams/options?courseId=c')?.path, '/mock-exams/options')
  assert.equal(routeFor(contract, 'GET', '/mock-exams/m1')?.path, '/mock-exams/:')
})

test('an answer the web app cannot use fails, and says which field', async () => {
  await checkAnswer('GET', '/courses', answer([course]))
  // More than the web app reads is fine, and so is an error answer or a route it does not call.
  await checkAnswer('GET', '/courses', answer([{ ...course, extra: 1 }]))
  await checkAnswer('GET', '/courses', answer({ error: 'x' }, 500))
  await checkAnswer('POST', '/pages/p1/append', answer({ anything: true }))

  const fails = (body: unknown, message: RegExp) =>
    assert.rejects(checkAnswer('GET', '/courses', answer(body)), message)
  const { name: _, ...unnamed } = course
  await fails([unnamed], /\[0\]\.name is missing/)
  await fails([{ ...course, description: 5 }], /\[0\]\.description/)
  await fails([{ ...course, role: 'boss' }], /\[0\]\.role: "boss" is not one of the values/)
  await fails({ courses: [course] }, /a list expected, got object/)
  await assert.rejects(checkAnswer('POST', '/courses', answer(null, 204)), /an object expected, got nothing/)
})

test('unions, optional fields, records and types that contain themselves', () => {
  const tree: Shape = {
    is: 'object',
    fields: {
      kind: { shape: { is: 'literal', value: 'node' }, optional: false },
      children: { shape: { is: 'list', of: { is: 'ref', to: 0 } }, optional: true },
    },
  }
  const types = { 0: tree }
  assert.deepEqual(differences({ kind: 'node', children: [{ kind: 'node' }] }, tree, types), [])
  assert.deepEqual(differences({ kind: 'node', children: [{ kind: 'leaf' }] }, tree, types), [
    'the answer.children[0].kind: "node" expected, got "leaf"',
  ])
  const record: Shape = { is: 'object', fields: {}, rest: { is: 'number' } }
  assert.deepEqual(differences({ a: 1, b: 'x' }, record, {}), ['the answer.b: a number expected, got string'])
  // The part of a union that fits best says what is wrong.
  const either: Shape = { is: 'union', of: [{ is: 'null' }, { is: 'ref', to: 0 }] }
  assert.deepEqual(differences(null, either, types), [])
  assert.deepEqual(differences({}, either, types), ['the answer.kind is missing'])
  assert.equal(differences(5, either, types).length, 1)
})
