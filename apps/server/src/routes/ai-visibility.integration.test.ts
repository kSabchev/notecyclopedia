import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

test('AI source visibility', { skip: !testDatabaseUrl }, async (t) => {
  if (!testDatabaseUrl) return
  const fake = await fakeClaude(t, () => ({ text: 'Done' }))
  const api = await startTestApi(t, testDatabaseUrl, { env: claudeEnv(fake) })
  const { db, schema, orm } = api
  const { hubTargets } = await import('../services/topic-hub')
  const { planPages } = await import('../services/study/exam-plan')
  const student = await api.signup('student')
  const { id: courseId } = await api.createCourse(student, 'Mechanics')
  const page = (marker: string) =>
    api.createPage(student, {
      courseId,
      title: `Inertia ${marker}`,
      content: [{ type: 'paragraph', content: [{ type: 'text', text: `Inertia ${marker}` }] }],
    })
  const visible = await page('openpage')
  const hidden = await page('privatepage')
  for (const [pageId, marker] of [
    [null, 'loosefile'],
    [visible.id, 'openfile'],
    [hidden.id, 'privatefile'],
  ] as const) {
    const [file] = await db
      .insert(schema.files)
      .values({
        courseId,
        pageId,
        name: marker,
        mime: 'text/plain',
        size: 20,
        storageKey: crypto.randomUUID(),
        uploadedBy: student.id,
      })
      .returning()
    assert.ok(file)
    await db.insert(schema.chunks).values({
      courseId,
      sourceType: 'file',
      sourceId: file.id,
      position: 0,
      text: `Inertia ${marker}`,
    })
  }
  // Simulate the interval between a visibility change and the reindex worker.
  await db.update(schema.pages).set({ aiVisible: false }).where(orm.eq(schema.pages.id, hidden.id))
  const chat = (pageIds?: string[]) =>
    api.send(student, 'POST', '/ai/chat', {
      mode: 'ask',
      message: 'Inertia',
      courseIds: [courseId],
      pageIds,
    })

  await t.test('default chat excludes stale pages and their files', async () => {
    const response = await chat()
    assert.equal(response.status, 200)
    const stream = await response.text()
    const prompt = JSON.stringify(fake.requests.at(-1))
    for (const marker of ['openpage', 'openfile', 'loosefile']) assert.ok(prompt.includes(marker), marker)
    assert.deepEqual(
      ['privatepage', 'privatefile'].filter((marker) => prompt.includes(marker) || stream.includes(marker)),
      [],
    )
  })

  await t.test('explicit selection rejects hidden pages before calling Claude', async () => {
    const before = fake.requests.length
    const response = await chat([visible.id, hidden.id])
    await response.text()
    assert.deepEqual([response.status, fake.requests.length - before], [403, 0])
  })

  await t.test('only a visible page can supply a common mistake to a check', async () => {
    const body = {
      courseId,
      title: 'Motion',
      type: 'lecture',
      content: {
        type: 'doc',
        content: [],
        mistakeNote: { mistake: 'radius confusion', hint: 'private hint marker' },
      },
    }
    const { id } = await api.ok<{ id: string }>(api.send(student, 'POST', '/pages', body), 201)
    const check = () =>
      api.send(student, 'POST', '/ai/chat', { mode: 'check', message: 'My attempt', pageIds: [id] })
    const before = fake.requests.length
    const response = await check()
    assert.equal(response.status, 200)
    assert.doesNotMatch(await response.text(), /private hint marker/)
    const request = JSON.stringify(fake.requests.at(-1))
    assert.match(request, /radius confusion/)
    assert.doesNotMatch(request, /private hint marker/)
    await db.update(schema.pages).set({ aiVisible: false }).where(orm.eq(schema.pages.id, id))
    assert.equal((await check()).status, 403)
    assert.equal(fake.requests.length - before, 1)
  })

  await t.test('hub targets omit hidden lectures', async () => {
    const targets = await hubTargets(courseId, 'Inertia')
    assert.deepEqual(new Set(targets.map((target) => target.pageId)), new Set([visible.id]))
  })

  await t.test('hub terms respect the visibility of their page', async () => {
    await db.insert(schema.terms).values(
      [visible, hidden].map(({ id }) => ({
        pageId: id,
        nodeId: 'section',
        text: 'Torque',
        position: 0,
        level: 2,
      })),
    )
    const targets = await hubTargets(courseId, 'Torque')
    assert.deepEqual(
      targets.map((target) => target.pageId),
      [visible.id],
    )
  })

  await t.test('vector-only retrieval checks current page and file visibility', async (t) => {
    const { env } = await import('../env')
    const { retrieve } = await import('../services/retrieval')
    const embedding = Array(1024).fill(1)
    await db.update(schema.chunks).set({ embedding }).where(orm.eq(schema.chunks.courseId, courseId))
    t.mock.method(globalThis, 'fetch', async () => Response.json({ data: [{ index: 0, embedding }] }))
    const previous = env.voyageKey
    try {
      env.voyageKey = 'test'
      const results = await retrieve('unmatchedword', student.id, { courseIds: [courseId] })
      assert.deepEqual(results.map((row) => row.title).sort(), ['Inertia openpage', 'loosefile', 'openfile'])
    } finally {
      env.voyageKey = previous
    }
  })

  for (const scope of [undefined, [visible, hidden]]) {
    await t.test(`exam plan omits hidden pages (${scope ? 'selected' : 'course'})`, async () => {
      const pages = await planPages(courseId, scope)
      assert.deepEqual(
        pages.map((page) => page.id),
        [visible.id],
      )
    })
  }
})
