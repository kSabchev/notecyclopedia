import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

/** Everything written to the log while `run` runs. */
async function logged(run: () => Promise<void>): Promise<string> {
  let text = ''
  const { write } = process.stderr
  process.stderr.write = ((chunk: string | Uint8Array) => {
    text += chunk.toString()
    return true
  }) as typeof write
  try {
    await run()
  } finally {
    process.stderr.write = write
  }
  return text
}

test(
  'failures are logged with a reference and no private text; use is counted without users',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const adminEmail = `reports-admin-${crypto.randomUUID()}@example.test`
    const api = await startTestApi(t, testDatabaseUrl, { env: { ADMIN_EMAILS: adminEmail } })
    const { request, send, ok } = api
    const student = await api.signup('student')

    await t.test('every answer has a request id, and a failure names it', async () => {
      const fine = await request(student, '/courses')
      const id = fine.headers.get('x-request-id')
      assert.match(id ?? '', /^[0-9a-f]{8}$/)

      // A NUL character passes the checks and fails in the database, whose error quotes the text.
      let reference = ''
      const text = await logged(async () => {
        const failed = await send(student, 'POST', '/courses', { name: 'Private\u0000 course name' })
        assert.equal(failed.status, 500)
        const { error } = (await failed.json()) as { error: string }
        reference = /reference ([0-9a-f]{8})/.exec(error)?.[1] ?? ''
        assert.equal(reference, failed.headers.get('x-request-id'))
      })
      assert.match(text, /ERROR unexpected error/)
      assert.match(text, /error=DatabaseError/)
      assert.match(text, /ERROR request failed .*route=\/api\/courses status=500/)
      assert.ok(text.includes(`requestId=${reference}`))
      assert.doesNotMatch(text, /Private|course name|example\.test/)
    })

    await t.test('the web app reports its errors, a few a minute', async () => {
      const report = {
        name: 'TypeError',
        message: 'Cannot read "my note text"',
        stack:
          'TypeError: my note text\n    at Page (https://host/assets/PageView-abc.js?t=1:10:20)\n  secret line',
        screen: '/pages/$pageId',
      }
      const text = await logged(async () => {
        assert.equal((await send(student, 'POST', '/reports/errors', report)).status, 204)
      })
      assert.match(text, /web app error .*error=TypeError message=Cannot read "…" screen=\/pages\/\$pageId/)
      assert.match(text, /PageView-abc\.js:10:20/)
      assert.doesNotMatch(text, /note text|secret line/)
      // An address with an id in it is not a screen.
      const wrong = { ...report, screen: `/pages/${crypto.randomUUID()}?q=x` }
      assert.equal((await send(student, 'POST', '/reports/errors', wrong)).status, 400)
      const statuses: number[] = []
      await logged(async () => {
        for (let i = 0; i < 12; i++)
          statuses.push((await send(student, 'POST', '/reports/errors', report)).status)
      })
      assert.ok(statuses.includes(429))
    })

    await t.test('screens and actions are counted per day, shown to admins only', async () => {
      const usage = async () => {
        const { features } = await ok<{ features: { feature: string; count: number }[] }>(
          request(student, '/admin/feature-usage?days=1'),
        )
        return new Map(features.map((f) => [f.feature, f.count]))
      }
      assert.equal((await request(student, '/admin/feature-usage')).status, 403)
      await api.db
        .update(api.schema.user)
        .set({ email: adminEmail })
        .where(api.orm.eq(api.schema.user.id, student.id))
      const before = await usage()
      const course = await api.createCourse(student, 'Counted')
      await api.createPage(student, { courseId: course.id, title: 'Counted' })
      assert.equal((await send(student, 'POST', '/pages', { title: '' })).status, 400)
      const screens = { '/lectures': 2, '/pages/$pageId': 1 }
      assert.equal((await send(student, 'POST', '/reports/screens', { screens })).status, 204)
      const bad = { screens: { 'my search text': 1 } }
      assert.equal((await send(student, 'POST', '/reports/screens', bad)).status, 400)
      // Other test files count in the same database at the same time: at least these.
      const grew = (after: Map<string, number>, key: string, by: number) =>
        (after.get(key) ?? 0) >= (before.get(key) ?? 0) + by
      await api.waitFor('Counting', async () => {
        const after = await usage()
        return (
          grew(after, 'page-created', 1) && grew(after, '/lectures', 2) && grew(after, '/pages/$pageId', 1)
        )
      })
      const columns = Object.keys(api.orm.getTableColumns(api.schema.featureUsage))
      assert.deepEqual(columns, ['day', 'feature', 'count'])
    })
  },
)
