import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

const text = (value: string) => [{ type: 'text', text: value }]

/**
 * Every answer in these tests is checked against the web app's types by `request` (testing/contract.ts). This file
 * asks for the ones the other tests do not reach, so all the routes the web app calls are covered.
 */
test(
  'routes no other test calls answer what the web app expects',
  { skip: !testDatabaseUrl, timeout: 90_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const answers: Record<string, unknown> = {
      daily_question: {
        question: 'What is the shape of an orbit?',
        answer: 'An ellipse, by Kepler’s first law.',
      },
      draft_topic_hub: {
        overview: 'Orbits are ellipses.',
        formulasHeading: 'Formulas',
        formulas: [{ latex: 'v^2 = \\mu / r', description: 'Circular speed' }],
        coveredHeading: 'Where it is covered',
        covered: [{ ref: 'R1', note: 'The lecture on it.' }],
      },
      create_article_draft: {
        title: 'Orbits',
        tags: ['orbits'],
        blocks: [
          { type: 'heading', text: 'Ellipses' },
          { type: 'paragraph', text: 'Orbits are ellipses.' },
          { type: 'formula', latex: 'r = p / (1 + e \\cos\\nu)' },
        ],
      },
      review_calculator: { findings: [{ severity: 'note', key: 'v', message: 'Solved for the speed.' }] },
      propose_revision_plan: {
        title: 'Orbits exam',
        days: [{ day: 1, items: [{ ref: null, lecture: 1, focus: 'Read about ellipses' }] }],
      },
    }
    const asked: string[] = []
    const fake = await fakeClaude(t, (request) => {
      const choice = request.tool_choice
      const name = choice?.type === 'tool' ? choice.name : (request.tools?.[0] as { name: string }).name
      asked.push(name)
      const input = answers[name]
      assert.ok(input, `No stand-in answer for ${name}`)
      return { tools: [{ name, input }] }
    })
    const admin = 'contract-admin@example.test'
    const api = await startTestApi(t, testDatabaseUrl, {
      jobs: true,
      env: { ...claudeEnv(fake), AI_DAILY_TOKEN_LIMIT: '1000000', ADMIN_EMAILS: admin },
    })
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const course = await api.createCourse(owner, 'Orbits')
    const content = [
      { type: 'heading', attrs: { id: 'h-ellipse', level: 2 }, content: text('Ellipses') },
      {
        type: 'paragraph',
        content: text('Every closed orbit is an ellipse with the body at a focus. '.repeat(12)),
      },
    ]
    const page = await api.createPage(owner, {
      courseId: course.id,
      title: 'Ellipses',
      lectureNumber: 1,
      content,
    })
    const spare = await api.createPage(owner, { courseId: course.id, title: 'Spare', type: 'note' })

    // Pages.
    assert.equal(
      (await send(owner, 'PUT', '/pages/order', { courseId: course.id, pageIds: [page.id, spare.id] }))
        .status,
      204,
    )
    const first = await ok<{ title: string }>(request(owner, `/pages/${page.id}/revisions/1`))
    assert.equal(first.title, 'Ellipses')
    assert.equal((await send(owner, 'DELETE', `/pages/${spare.id}`)).status, 204)

    // Files.
    const [file] = await ok<{ id: string }[]>(
      api.upload(owner, course.id, [{ name: 'orbits.txt', body: 'Orbits are ellipses. '.repeat(40) }]),
      201,
    )
    assert.ok(file)
    await api.waitFor('Indexing the upload', async () => {
      const files = await ok<{ status: string }[]>(request(owner, `/files?courseId=${course.id}`))
      return files[0]?.status === 'indexed'
    })
    assert.equal((await ok<{ parts: number }>(request(owner, `/files/${file.id}/article-plan`))).parts, 1)
    const draft = await ok<{ title: string }>(send(owner, 'POST', `/files/${file.id}/article-draft`, {}))
    assert.equal(draft.title, 'Orbits')
    assert.equal((await send(owner, 'DELETE', `/files/${file.id}`)).status, 204)

    // Single-answer AI features.
    const hub = await ok<{ targets: number }>(
      send(owner, 'POST', '/ai/topic-hub', { courseId: course.id, topic: 'ellipse' }),
    )
    assert.ok(hub.targets > 0)
    const calculator = await api.createCalculator(owner, 'Speed')
    const rework = await ok<{ findings: unknown[] }>(
      send(owner, 'POST', `/ai/calculators/${calculator.id}/rework`, { instructions: 'Solve for the speed' }),
    )
    assert.equal(rework.findings.length, 1)
    await send(owner, 'POST', '/daily/today', { courseId: course.id })
    const today = await ok<{ question: { question: string } | null }>(request(owner, '/daily/today'))
    assert.match(today.question?.question ?? '', /shape of an orbit/)
    assert.ok((await send(owner, 'POST', '/daily', { courseId: course.id })).ok)

    // A plan, read on its own.
    const examDate = new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10)
    const made = await send(owner, 'POST', '/study/plans', {
      courseId: course.id,
      examDate,
      minutesPerDay: 60,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    })
    assert.ok(made.ok, await made.clone().text())
    const plan = (await made.json()) as { id: string }
    assert.equal(
      (await ok<{ title: string }>(request(owner, `/study/plans/${plan.id}`))).title,
      'Orbits exam',
    )

    // Administration.
    assert.deepEqual(await ok(request(owner, '/admin/access')), { isAdmin: false })
    assert.equal((await request(owner, '/admin/claude-calls')).status, 403)
    await api.db.update(api.schema.user).set({ email: admin }).where(api.orm.eq(api.schema.user.id, owner.id))
    assert.deepEqual(await ok(request(owner, '/admin/access')), { isAdmin: true })
    const log = await ok<{ calls: { operation: string }[] }>(
      request(owner, '/admin/claude-calls?limit=50&offset=0'),
    )
    assert.ok(log.calls.length >= asked.length)
  },
)
