import assert from 'node:assert/strict'
import fs from 'node:fs'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test('upload access is checked before disk storage', { skip: !testDatabaseUrl }, async (t) => {
  if (!testDatabaseUrl) return
  const api = await startTestApi(t, testDatabaseUrl)
  const owner = await api.signup('owner')
  const viewer = await api.signup('viewer')
  const editor = await api.signup('editor')
  const { id: courseId } = await api.courseWith(owner, 'Mechanics', [
    [viewer, 'viewer'],
    [editor, 'editor'],
  ])
  const other = await api.createCourse(owner, 'Optics')
  const page = await api.createPage(owner, { courseId, title: 'Momentum' })
  const files = [{ name: 'notes.txt', body: 'Practice' }]
  // A directory listing alone would miss files written and then removed on rejection.
  const writes = t.mock.method(fs, 'createWriteStream')
  for (const [name, actor, target, fields, status] of [
    ['viewer', viewer, courseId, {}, 403],
    ['invalid course ID', editor, 'invalid', {}, 400],
    ['non-member', editor, other.id, {}, 404],
    ['page in another course', owner, other.id, { pageId: page.id }, 400],
  ] as const) {
    await t.test(name, async () => {
      const before = writes.mock.callCount()
      const response = await api.upload(actor, target, files, fields)
      assert.equal(response.status, status)
      assert.equal(writes.mock.callCount(), before)
    })
  }
  await t.test('file before multipart course ID cannot bypass the check', async () => {
    const body = new FormData()
    body.append('files', new Blob(['Notes']), 'early.txt')
    body.append('courseId', courseId)
    const before = writes.mock.callCount()
    const response = await api.request(viewer, '/files', { method: 'POST', body })
    assert.equal(response.status, 400)
    assert.equal(writes.mock.callCount(), before)
  })
  await t.test('multipart fields cannot redirect an authorised upload', async () => {
    const body = new FormData()
    body.append('files', new Blob(['Notes']), 'notes.txt')
    body.append('courseId', other.id)
    const response = await api.request(editor, `/files?courseId=${courseId}`, { method: 'POST', body })
    assert.equal(response.status, 400)
    const { env } = await import('../env')
    assert.deepEqual(await fs.promises.readdir(env.uploadDir), [])
    assert.deepEqual(await api.ok(api.request(owner, '/files')), [])
  })
  await t.test('editor can store a file on a course page', async () => {
    const before = writes.mock.callCount()
    const rows = await api.ok<{ courseId: string; pageId: string }[]>(
      api.upload(editor, courseId, files, { pageId: page.id }),
      201,
    )
    assert.equal(writes.mock.callCount(), before + 1)
    assert.equal(rows[0]?.courseId, courseId)
    assert.equal(rows[0]?.pageId, page.id)
  })
})
