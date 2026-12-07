import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AI_RESULT_TTL_MS, forgetAiResults, remembered } from './ai-results'

test('AI results are kept per user and request for a while, shared while pending, and never kept on failure', async () => {
  forgetAiResults()
  let calls = 0
  const make = async () => ({ n: ++calls })
  const t0 = Date.UTC(2026, 11, 7, 10, 0, 0)

  // Made once; the same request again is the kept result, with when it was made.
  assert.deepEqual(await remembered('u1', 'review', { id: 'c', spec: 1 }, false, make, t0), {
    n: 1,
    rememberedAt: null,
  })
  assert.deepEqual(await remembered('u1', 'review', { id: 'c', spec: 1 }, false, make, t0 + 60_000), {
    n: 1,
    rememberedAt: new Date(t0).toISOString(),
  })
  // Another user, operation or request (e.g. the calculator changed) is made anew.
  assert.equal((await remembered('u2', 'review', { id: 'c', spec: 1 }, false, make, t0)).n, 2)
  assert.equal((await remembered('u1', 'rework', { id: 'c', spec: 1 }, false, make, t0)).n, 3)
  assert.equal((await remembered('u1', 'review', { id: 'c', spec: 2 }, false, make, t0)).n, 4)
  // Asking for a fresh one makes it and keeps it instead.
  assert.equal((await remembered('u1', 'review', { id: 'c', spec: 1 }, true, make, t0 + 1000)).n, 5)
  assert.equal((await remembered('u1', 'review', { id: 'c', spec: 1 }, false, make, t0 + 2000)).n, 5)
  // Too old: made again.
  assert.equal(
    (await remembered('u1', 'review', { id: 'c', spec: 1 }, false, make, t0 + 1000 + AI_RESULT_TTL_MS + 1)).n,
    6,
  )

  // Two identical requests at once share one call.
  let release = () => {}
  const slow = () =>
    new Promise<{ n: number }>((resolve) => {
      calls++
      release = () => resolve({ n: calls })
    })
  const first = remembered('u1', 'draft', 'f', false, slow, t0)
  const second = remembered('u1', 'draft', 'f', false, slow, t0 + 10)
  release()
  const [a, b] = await Promise.all([first, second])
  assert.equal(a.n, b.n)
  assert.equal(calls, 7)

  // A failure is not kept.
  await assert.rejects(
    remembered('u1', 'hub', 'x', false, () => Promise.reject(new Error('overloaded')), t0),
    /overloaded/,
  )
  assert.equal((await remembered('u1', 'hub', 'x', false, make, t0)).n, 8)
})
