import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CourseOverviewData, OverviewSummary } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

test(
  'AI summaries: made on request by an editor, kept for the course, outdated when the pages change',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const fake = await fakeClaude(t, () => ({
      tools: [
        { name: 'save_summary', input: { gist: 'Orbits are ellipses.', points: ['Kepler', 'Energy'] } },
      ],
    }))
    const api = await startTestApi(t, testDatabaseUrl, {
      env: { ...claudeEnv(fake), AI_DAILY_TOKEN_LIMIT: '1000000' },
    })
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const viewer = await api.signup('viewer')
    const course = await api.courseWith(owner, 'Orbits', [[viewer, 'viewer']])
    const kepler = await ok<{ id: string }>(
      send(owner, 'POST', '/pages', {
        courseId: course.id,
        title: 'Kepler orbits',
        type: 'lecture',
        lectureNumber: 1,
        content: {
          type: 'doc',
          content: [
            {
              type: 'heading',
              attrs: { id: 'h-ellipse', level: 2 },
              content: [{ type: 'text', text: 'Ellipse' }],
            },
          ],
        },
      }),
      201,
    )
    // A page hidden from AI is not summarised.
    await ok(
      send(owner, 'POST', '/pages', {
        courseId: course.id,
        title: 'Private notes',
        type: 'note',
        lectureNumber: 1,
        aiVisible: false,
      }),
      201,
    )
    const summarise = (who: typeof owner, scope: unknown) =>
      send(who, 'POST', `/overview/${course.id}/summaries`, { scope })
    const summaries = async () =>
      (await ok<CourseOverviewData>(request(viewer, `/overview/${course.id}`))).summaries

    // Nothing to summarise, or not an editor: no call.
    assert.equal((await summarise(owner, 2)).status, 400)
    assert.equal((await summarise(viewer, 1)).status, 403)
    assert.equal(fake.requests.length, 0)

    const made = await ok<OverviewSummary>(summarise(owner, 1))
    assert.deepEqual(
      [made.gist, made.points, made.outdated],
      ['Orbits are ellipses.', ['Kepler', 'Energy'], false],
    )
    assert.equal(fake.requests.length, 1)
    // The cheap model, given the outline of the lecture.
    const sent = fake.requests[0]
    assert.equal(sent?.model, 'claude-haiku-5-5')
    const prompt = sent?.messages[0]?.content
    assert.ok(typeof prompt === 'string' && prompt.includes('Page "Kepler orbits" (lecture)\n- Ellipse'))
    assert.equal((await summaries())['lecture:1']?.outdated, false)

    // Asking again while the pages are unchanged costs nothing.
    await ok<OverviewSummary>(summarise(owner, 1))
    assert.equal(fake.requests.length, 1)

    // A new heading makes it outdated (kept, not remade); asking again remakes it.
    await api.db
      .update(api.schema.pages)
      .set({
        content: {
          type: 'doc',
          content: [
            {
              type: 'heading',
              attrs: { id: 'h-ellipse', level: 2 },
              content: [{ type: 'text', text: 'Ellipse' }],
            },
            {
              type: 'heading',
              attrs: { id: 'h-energy', level: 2 },
              content: [{ type: 'text', text: 'Energy' }],
            },
          ],
        },
      })
      .where(api.orm.eq(api.schema.pages.id, kepler.id))
    assert.equal((await summaries())['lecture:1']?.outdated, true)
    assert.equal(fake.requests.length, 1)
    await ok<OverviewSummary>(summarise(owner, 1))
    assert.equal(fake.requests.length, 2)
    assert.equal((await summaries())['lecture:1']?.outdated, false)

    // The course summary is kept under its own key.
    await ok<OverviewSummary>(summarise(owner, 'course'))
    assert.deepEqual(Object.keys(await summaries()).sort(), ['course', 'lecture:1'])
  },
)
