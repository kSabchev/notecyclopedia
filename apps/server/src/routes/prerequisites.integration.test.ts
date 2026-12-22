import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test('prerequisite titles require current access to both pages', { skip: !testDatabaseUrl }, async (t) => {
  if (!testDatabaseUrl) return
  const api = await startTestApi(t, testDatabaseUrl)
  const owner = await api.signup('owner')
  const reader = await api.signup('reader')
  const source = await api.courseWith(owner, 'Mechanics', [[reader, 'viewer']])
  const target = await api.courseWith(owner, 'Math', [[reader, 'viewer']])
  const math = await api.createPage(owner, { courseId: target.id, title: 'Vectors' })
  const lecture = await api.createPage(owner, {
    courseId: source.id,
    title: 'Forces',
    content: ['', '#addition'].map((hash) => ({
      type: 'paragraph',
      content: [
        {
          type: 'text',
          text: 'Review',
          marks: [{ type: 'link', attrs: { href: `/pages/${math.id}${hash}` } }],
        },
      ],
    })),
  })
  const read = () => api.request(reader, `/pages/${lecture.id}/prerequisites`)
  assert.deepEqual(await api.ok(read()), [{ id: math.id, title: 'Vectors' }])
  const remove = (course: string) =>
    api.request(owner, `/courses/${course}/members/${reader.id}`, { method: 'DELETE' })
  assert.equal((await remove(target.id)).status, 204)
  assert.deepEqual(await api.ok(read()), [])
  assert.equal((await remove(source.id)).status, 204)
  // The existing course guard hides the source course from non-members.
  assert.equal((await read()).status, 404)
})
