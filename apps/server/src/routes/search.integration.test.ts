import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SearchHit } from '@nc/shared'
import { type Actor, startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'global search respects calculator ownership and course membership',
  { skip: !testDatabaseUrl },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const owner = await api.signup('owner')
    const viewer = await api.signup('viewer')
    const { id: courseId } = await api.courseWith(owner, 'Mechanics', [[viewer, 'viewer']])
    const speed = await api.createCalculator(owner, 'Orbit speed', { courseId })
    const period = await api.createCalculator(viewer, 'Orbit period', { courseId })
    const radius = await api.createCalculator(viewer, 'Orbit radius')

    async function checkResults(
      actor: Actor,
      expected: { id: string; name: string; courseId: string | null }[],
    ) {
      const hits = await api.ok<SearchHit[]>(api.request(actor, '/search?q=Orbit'))
      const calculators = hits.filter((hit) => hit.kind === 'calculator')
      assert.deepEqual(
        new Map(calculators.map((hit) => [hit.id, [hit.title, hit.courseId]])),
        new Map(expected.map((calc) => [calc.id, [calc.name, calc.courseId]])),
      )
    }

    await t.test('course owner cannot see the viewer’s calculators', () => checkResults(owner, [speed]))
    await t.test('viewer sees only their own tagged and untagged calculators', () =>
      checkResults(viewer, [period, radius]),
    )
    await t.test('removed viewer keeps both personal calculators without course tags', async () => {
      const response = await api.request(owner, `/courses/${courseId}/members/${viewer.id}`, {
        method: 'DELETE',
      })
      assert.equal(response.status, 204)
      await checkResults(viewer, [{ ...period, courseId: null }, radius])
    })
  },
)
