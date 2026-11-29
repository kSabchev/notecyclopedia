import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CourseOverviewData } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'course overview: concepts with definitions, formulas with pins, and personal key-concept stars',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const stranger = await api.signup('stranger')
    const course = await ok<{ id: string }>(send(owner, 'POST', '/courses', { name: 'Orbits' }), 201)
    const text = (t: string) => ({ type: 'text', text: t })
    const page = async (title: string, lectureNumber: number | null, content: unknown[]) =>
      ok<{ id: string }>(
        send(owner, 'POST', '/pages', {
          courseId: course.id,
          title,
          type: 'lecture',
          lectureNumber,
          content: { type: 'doc', content },
        }),
        201,
      )
    const kepler = await page('Kepler orbits', 1, [
      { type: 'heading', attrs: { id: 'h-ellipse', level: 2 }, content: [text('Ellipse')] },
      { type: 'paragraph', content: [text('An orbit is an ellipse with the body at a focus. More detail.')] },
      {
        type: 'formula',
        attrs: { id: 'f-r', latex: 'r = a(1 - e^2)/(1 + e cos nu)', label: 'Orbit equation' },
      },
    ])
    await page('Loose notes', null, [
      { type: 'heading', attrs: { id: 'h-misc', level: 2 }, content: [text('Miscellany')] },
    ])
    assert.equal(
      (await send(owner, 'POST', '/formulas/pins', { pageId: kepler.id, nodeId: 'f-r' })).status,
      204,
    )

    const overview = () => ok<CourseOverviewData>(request(owner, `/overview/${course.id}`))
    let data = await overview()
    // Lectures first, then pages without a lecture.
    assert.deepEqual(
      data.pages.map((p) => [p.title, p.lectureNumber]),
      [
        ['Kepler orbits', 1],
        ['Loose notes', null],
      ],
    )
    assert.deepEqual(data.pages[0]?.concepts, [
      {
        nodeId: 'h-ellipse',
        text: 'Ellipse',
        level: 2,
        definition: 'An orbit is an ellipse with the body at a focus.',
        starred: false,
      },
    ])
    assert.deepEqual(
      data.formulas.map((f) => [f.label, f.lectureNumber, f.pinned]),
      [['Orbit equation', 1, true]],
    )

    // Stars are personal; a heading that is not on the page cannot be starred.
    assert.equal(
      (await send(owner, 'POST', '/overview/stars', { pageId: kepler.id, nodeId: 'h-ellipse' })).status,
      204,
    )
    assert.equal(
      (await send(owner, 'POST', '/overview/stars', { pageId: kepler.id, nodeId: 'nope' })).status,
      404,
    )
    data = await overview()
    assert.equal(data.pages[0]?.concepts[0]?.starred, true)
    assert.equal(
      (await request(owner, `/overview/stars?pageId=${kepler.id}&nodeId=h-ellipse`, { method: 'DELETE' }))
        .status,
      204,
    )
    assert.equal((await overview()).pages[0]?.concepts[0]?.starred, false)

    // Someone outside the course sees nothing and cannot star.
    assert.equal((await request(stranger, `/overview/${course.id}`)).status, 404)
    assert.equal(
      (await send(stranger, 'POST', '/overview/stars', { pageId: kepler.id, nodeId: 'h-ellipse' })).status,
      404,
    )
  },
)
