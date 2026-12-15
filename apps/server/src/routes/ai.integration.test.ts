import assert from 'node:assert/strict'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import type { AiStreamEvent } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { type FakeReply, claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

/** The events of a streamed answer. */
async function events(response: Response): Promise<AiStreamEvent[]> {
  assert.equal(response.status, 200, await response.clone().text())
  return (await response.text())
    .split('\n\n')
    .filter((frame) => frame.startsWith('data: '))
    .map((frame) => JSON.parse(frame.slice(6)) as AiStreamEvent)
}
const textOf = (evs: AiStreamEvent[]) => evs.map((e) => (e.type === 'text' ? e.text : '')).join('')
const lastContent = (request: Anthropic.MessageCreateParams) =>
  JSON.stringify(request.messages.at(-1)?.content)

const speedSpec = {
  name: 'Circular speed',
  inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
  constants: { mu: 398600.4418 },
  constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km^3/s^2' } },
  outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
}

test(
  'AI routes against a stand-in for Claude: chat, sessions, tools, calculators, checks and the budget',
  {
    skip: !testDatabaseUrl,
    timeout: 120_000,
  },
  async (t) => {
    if (!testDatabaseUrl) return
    // Each request is answered by its feature: chat calls a tool first, then answers; the others call their tool.
    let quizzes = 0
    const fake = await fakeClaude(t, (request): FakeReply => {
      const tools = (request.tools ?? []).map((tool) => ('name' in tool ? tool.name : ''))
      const answered = lastContent(request).includes('tool_result')
      if (tools.includes('find_calculators')) {
        if (!answered && lastContent(request).includes('Which calculator'))
          return { tools: [{ name: 'find_calculators', input: { query: 'circular speed' } }] }
        return { text: 'A Hohmann transfer uses two burns between circular orbits.' }
      }
      if (tools.includes('save_calculator'))
        return answered ? { text: 'Saved.' } : { tools: [{ name: 'save_calculator', input: speedSpec }] }
      if (tools.includes('lecture_quiz')) {
        quizzes++
        return {
          tools: [
            {
              name: 'lecture_quiz',
              input: {
                questions: [
                  {
                    section: 'S1',
                    question: `Quiz ${quizzes}: why does the orbit touch both circles?`,
                    answer: 'It is tangent to both.',
                  },
                  {
                    section: 'S2',
                    question: `Quiz ${quizzes}: when do you burn?`,
                    answer: 'At the right phase.',
                  },
                ],
              },
            },
          ],
        }
      }
      if (tools.includes('quick_check'))
        return {
          tools: [
            {
              name: 'quick_check',
              input: { questions: [{ question: 'Why two burns?', answer: 'One to leave, one to arrive.' }] },
            },
          ],
        }
      if (tools.includes('review_page')) {
        // Returns the section it was given with its paragraph reworded.
        const sent = lastContent(request)
        const heading = sent.includes('Second law') ? 'Second law' : 'Kepler'
        return {
          tools: [
            {
              name: 'review_page',
              input: {
                findings: [`Checked ${heading}`],
                content: JSON.stringify({
                  type: 'doc',
                  content: [
                    {
                      type: 'heading',
                      attrs: { level: 2, id: heading === 'Kepler' ? 'h-kepler' : 'h-second' },
                      content: [{ type: 'text', text: heading }],
                    },
                    { type: 'paragraph', content: [{ type: 'text', text: `${heading}, reworded.` }] },
                  ],
                }),
              },
            },
          ],
        }
      }
      if (tools.includes('review_calculator'))
        return { tools: [{ name: 'review_calculator', input: { findings: [] } }] }
      throw new Error(`Unexpected request with tools ${tools.join(', ')}`)
    })
    const api = await startTestApi(t, testDatabaseUrl, {
      env: { ...claudeEnv(fake), AI_DAILY_TOKEN_LIMIT: '1000000' },
    })
    const { db, schema, request, send, ok } = api
    const { eq } = api.orm
    const student = await api.signup('student')
    const outsider = await api.signup('outsider')
    const course = await api.createCourse(student, 'Astrodynamics')
    const lecture = await api.createPage(student, {
      courseId: course.id,
      title: 'Orbital transfers',
      content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'A Hohmann transfer uses two burns.' }] },
      ],
    })
    const myCalc = await api.createCalculator(student, 'Circular speed')
    const chat = (body: Record<string, unknown>, actor = student) => send(actor, 'POST', '/ai/chat', body)

    await t.test('the status says AI is configured', async () => {
      assert.deepEqual(await ok(request(student, '/ai/status')), { configured: true })
    })

    await t.test('a message needs text or a photo, and photos must be base64 images', async () => {
      assert.equal((await chat({ mode: 'tutor', message: '' })).status, 400)
      const photo = (data: string, mediaType = 'image/jpeg') => ({ mediaType, data })
      assert.equal(
        (await chat({ mode: 'check', message: '', attachments: [photo('not base64!')] })).status,
        400,
      )
      assert.equal(
        (await chat({ mode: 'check', message: '', attachments: [photo('AAAA', 'image/bmp')] })).status,
        400,
      )
      assert.equal((await chat({ mode: 'nope', message: 'Hi' })).status, 400)
    })

    let threadId = ''
    let answerId = ''
    await t.test('an answer streams with its sources, usage and a saved session', async () => {
      const before = fake.requests.length
      const evs = await events(await chat({ mode: 'ask', message: 'What is a Hohmann transfer?' }))
      assert.deepEqual(
        evs.map((e) => e.type),
        ['thread', 'citations', 'text', 'text', 'usage', 'done'],
      )
      const thread = evs[0]?.type === 'thread' ? evs[0] : null
      const cited = evs[1]?.type === 'citations' ? evs[1].citations : []
      const done = evs.at(-1)?.type === 'done' ? evs.at(-1) : null
      assert.ok(thread && done?.type === 'done')
      threadId = thread.threadId
      answerId = done.messageId
      assert.deepEqual(
        cited.map((c) => c.sourceId),
        [lecture.id],
        'Retrieved from the student’s own notes',
      )
      assert.equal(textOf(evs), 'A Hohmann transfer uses two burns between circular orbits.')
      const sent = fake.requests[before]
      assert.ok(sent?.stream, 'Chat answers are streamed')
      assert.match(lastContent(sent), /<sources>.*Hohmann transfer uses two burns/s)

      const sessions = await ok<{ id: string; title: string; mode: string }[]>(
        request(student, '/ai/threads'),
      )
      assert.deepEqual(
        sessions.map((s) => [s.id, s.mode]),
        [[threadId, 'ask']],
      )
      const saved = await ok<{ messages: { role: string; content: string; usage: unknown }[] }>(
        request(student, `/ai/threads/${threadId}`),
      )
      assert.deepEqual(
        saved.messages.map((m) => m.role),
        ['user', 'assistant'],
      )
      assert.ok(saved.messages[1]?.usage, 'The answer keeps its cost')
      assert.equal((await request(outsider, `/ai/threads/${threadId}`)).status, 404)
      assert.deepEqual(await ok(request(outsider, '/ai/threads')), [])

      const logged = await db
        .select({ operation: schema.claudeApiCalls.operation, status: schema.claudeApiCalls.status })
        .from(schema.claudeApiCalls)
        .where(eq(schema.claudeApiCalls.userId, student.id))
      assert.deepEqual(logged, [{ operation: 'chat', status: 'succeeded' }], 'Every call is in the usage log')
    })

    await t.test('a follow-up continues the session, and Claude may use the calculator tools', async () => {
      const before = fake.requests.length
      const evs = await events(await chat({ mode: 'tutor', message: 'Which calculator fits?', threadId }))
      assert.equal(evs[0]?.type === 'thread' && evs[0].threadId, threadId)
      const [first, second] = fake.requests.slice(before)
      assert.equal(first?.messages.length, 3, 'The earlier question and answer go along')
      assert.match(lastContent(second as Anthropic.MessageCreateParams), new RegExp(myCalc.id))
      assert.equal(fake.requests.length - before, 2, 'One tool round, then the answer')
      // The reader sees what Claude is doing while the tool runs, before the answer's text.
      const kinds = evs.map((e) => (e.type === 'activity' ? `activity:${e.tool}` : e.type))
      assert.ok(kinds.indexOf('activity:find_calculators') < kinds.indexOf('text'), kinds.join(' '))
      assert.equal((await chat({ mode: 'ask', message: 'Hi', threadId }, outsider)).status, 404)
    })

    await t.test('"Build calculator" answers with calculators, also on request for an answer', async () => {
      const evs = await events(await chat({ mode: 'calculator', message: 'Circular orbit speed' }))
      const made = evs.flatMap((e) => (e.type === 'calculator' ? [e.spec.name] : []))
      assert.deepEqual(made, ['Circular speed'])
      assert.ok(
        evs.some((e) => e.type === 'activity' && e.tool === 'calculators'),
        'Making them is shown',
      )

      const built = await ok<{ calculators: { name: string }[] }>(
        send(student, 'POST', '/ai/calculator', { context: 'Circular orbit speed', messageId: answerId }),
      )
      assert.deepEqual(
        built.calculators.map((c) => c.name),
        ['Circular speed'],
      )
      const [stored] = await db
        .select({ calculators: schema.aiMessages.calculators })
        .from(schema.aiMessages)
        .where(eq(schema.aiMessages.id, answerId))
      assert.deepEqual(
        stored?.calculators.map((c) => c.name),
        ['Circular speed'],
        'Kept with the answer',
      )
      assert.equal(
        (await send(outsider, 'POST', '/ai/calculator', { context: 'Speed', messageId: answerId })).status,
        404,
      )
    })

    await t.test('a quick check is made once and kept with the answer', async () => {
      const asked = () => send(student, 'POST', `/ai/messages/${answerId}/quick-check`, {})
      const check = await ok<{ questions: { question: string }[] }>(asked())
      assert.deepEqual(
        check.questions.map((q) => q.question),
        ['Why two burns?'],
      )
      const calls = fake.requests.length
      assert.deepEqual(await ok(asked()), check)
      assert.equal(fake.requests.length, calls, 'Asking again does not call Claude')
      assert.equal((await send(outsider, 'POST', `/ai/messages/${answerId}/quick-check`, {})).status, 404)
    })

    await t.test('lecture quizzes: saved questions first, new ones on the least-asked sections', async () => {
      type Quiz = {
        questions: { id: string; question: string; section: string; rating: string | null }[]
        fromBank: boolean
      }
      const heading = (id: string, text: string) => ({
        type: 'heading',
        attrs: { id, level: 2 },
        content: [{ type: 'text', text }],
      })
      const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
      const transfers = await api.createPage(student, {
        courseId: course.id,
        title: 'Lecture 2: transfers',
        lectureNumber: 2,
        content: [
          heading('h-hohmann', 'Hohmann'),
          para('The transfer orbit touches both circles.'),
          heading('h-phasing', 'Phasing'),
          para('Wait for the right phase angle.'),
        ],
      })
      await api.createPage(student, {
        courseId: course.id,
        title: 'Private notes',
        lectureNumber: 2,
        aiVisible: false,
        content: [para('Only for me.')],
      })
      const quiz = (actor = student, query = '', lectureNumber = 2) =>
        send(actor, 'POST', `/lectures/quiz${query}`, { courseId: course.id, lectureNumber })
      const rate = (id: string, rating: string | null, actor = student) =>
        send(actor, 'PATCH', `/lectures/quiz/questions/${id}`, { rating })
      const stats = async () =>
        (
          await ok<{ courseId: string; lectureNumber: number; saved: number; toRevisit: number }[]>(
            request(student, '/lectures/quiz/stats'),
          )
        ).find((s) => s.courseId === course.id && s.lectureNumber === 2)
      const calls = () => fake.requests.length

      // Nothing saved yet: Claude writes questions on the sections, and they are saved.
      const before = calls()
      const made = await ok<Quiz>(quiz())
      assert.equal(made.fromBank, false)
      assert.deepEqual(
        made.questions.map((q) => [q.question, q.section]),
        [
          ['Quiz 1: why does the orbit touch both circles?', 'Hohmann'],
          ['Quiz 1: when do you burn?', 'Phasing'],
        ],
      )
      const sent = lastContent(fake.requests.at(-1) as Anthropic.MessageCreateParams)
      assert.match(sent, /test themselves on lecture 2/)
      assert.match(sent, /Lecture 2: transfers › Hohmann/)
      assert.doesNotMatch(sent, /Only for me/, 'Pages hidden from AI are left out')
      assert.doesNotMatch(sent, /already has these questions/)
      assert.deepEqual(await stats(), { courseId: course.id, lectureNumber: 2, saved: 2, toRevisit: 0 })

      // Asking again practises the saved ones, without calling Claude.
      const [first, second] = made.questions as [Quiz['questions'][0], Quiz['questions'][0]]
      const again = await ok<Quiz>(quiz())
      assert.equal(again.fromBank, true)
      assert.equal(calls(), before + 1)
      assert.equal(again.questions.length, 2)

      // "Not yet" comes back first; "Got it" rests for a while.
      assert.equal((await rate(first.id, 'got')).status, 204)
      assert.equal((await rate(second.id, 'missed')).status, 204)
      assert.deepEqual(
        (await ok<Quiz>(quiz())).questions.map((q) => [q.id, q.rating]),
        [[second.id, 'missed']],
      )
      assert.equal((await stats())?.toRevisit, 1)

      // New questions on request: Claude sees the earlier ones so it asks something else.
      const fresh = await ok<Quiz>(quiz(student, '?fresh=1'))
      assert.equal(fresh.fromBank, false)
      assert.equal(calls(), before + 2)
      assert.match(
        lastContent(fake.requests.at(-1) as Anthropic.MessageCreateParams),
        /already has these questions[\s\S]*why does the orbit touch both circles/,
      )
      assert.equal((await stats())?.saved, 4)

      // Editing a section marks its questions: their answers may be out of date. The other section's stay unmarked.
      type Listed = Quiz['questions'][0] & { notesChanged: boolean }
      const changed = async () =>
        (await ok<Listed[]>(request(student, `/lectures/quiz/questions?courseId=${course.id}`)))
          .filter((q) => q.notesChanged)
          .map((q) => q.section)
      assert.deepEqual(await changed(), [])
      await ok(
        send(student, 'PUT', `/pages/${transfers.id}`, {
          title: 'Lecture 2: transfers',
          type: 'lecture',
          lectureNumber: 2,
          tags: [],
          aiVisible: true,
          baseRevision: transfers.revision,
          content: {
            type: 'doc',
            content: [
              heading('h-hohmann', 'Hohmann'),
              para('The transfer orbit is tangent to both circles, at periapsis and apoapsis.'),
              heading('h-phasing', 'Phasing'),
              para('Wait for the right phase angle.'),
            ],
          },
        }),
      )
      assert.deepEqual(
        await changed(),
        ['Hohmann', 'Hohmann'],
        'Both Hohmann questions, not the Phasing ones',
      )

      // The bank in Exam prep: listed by how they went, searched, practised without AI, and deleted.
      const list = (query: string, actor = student) =>
        request(actor, `/lectures/quiz/questions?courseId=${course.id}${query}`)
      const listed = async (query: string) =>
        (await ok<Quiz['questions']>(list(query))).map((q) => q.question)
      assert.equal((await listed('')).length, 4)
      assert.deepEqual(await listed('&filter=got'), [first.question])
      assert.deepEqual(await listed('&filter=missed'), [second.question])
      assert.equal((await listed('&filter=unrated')).length, 2)
      assert.deepEqual(await listed('&lectureNumber=2&q=phase'), [
        'Quiz 2: when do you burn?',
        second.question,
      ])
      assert.deepEqual(await listed('&q=100%'), [], 'A literal search')
      const listedLecture = (await ok<{ lectureNumber: number | null }[]>(list('&lectureNumber=2')))[0]
      assert.equal(listedLecture?.lectureNumber, 2)
      const practice = (body: Record<string, unknown>, actor = student) =>
        send(actor, 'POST', '/lectures/quiz/practice', { courseId: course.id, ...body })
      const calls2 = calls()
      const round = await ok<Quiz>(practice({}))
      assert.equal(round.fromBank, true)
      assert.equal(round.questions[0]?.id, second.id, '"Not yet" first, from the whole course')
      assert.equal(round.questions.length, 3, 'The "Got it" one rests')
      assert.equal((await ok<Quiz>(practice({ lectureNumber: 5 }))).questions.length, 0)
      assert.equal(calls(), calls2, 'Practice never calls Claude')
      assert.equal((await send(outsider, 'DELETE', `/lectures/quiz/questions/${first.id}`)).status, 404)
      assert.equal((await send(student, 'DELETE', `/lectures/quiz/questions/${first.id}`)).status, 204)
      assert.equal((await stats())?.saved, 3)

      // Only your own questions, only your courses, only lectures with notes.
      assert.equal((await practice({}, outsider)).status, 404)
      assert.equal((await list('', outsider)).status, 404)
      assert.equal((await list('&filter=maybe')).status, 400)
      assert.equal((await rate(first.id, null, outsider)).status, 404)
      assert.equal((await rate(first.id, 'maybe')).status, 400)
      assert.equal((await quiz(outsider)).status, 404)
      assert.equal((await quiz(student, '', 9)).status, 400, 'No notes for that lecture')
    })

    await t.test('calculator checks and rework: only your own', async () => {
      const review = await ok<{ findings: unknown[] }>(
        send(student, 'POST', `/ai/calculators/${myCalc.id}/review`, { locale: 'en' }),
      )
      assert.deepEqual(review.findings, [])
      // Asked again soon after: the same result, kept, without calling Claude; `fresh=1` makes a new one.
      const calls = fake.requests.length
      const again = await ok<{ findings: unknown[]; rememberedAt: string | null }>(
        send(student, 'POST', `/ai/calculators/${myCalc.id}/review`, { locale: 'en' }),
      )
      assert.equal(fake.requests.length, calls, 'Asking again does not call Claude')
      assert.notEqual(again.rememberedAt, null)
      const renewed = await ok<{ rememberedAt: string | null }>(
        send(student, 'POST', `/ai/calculators/${myCalc.id}/review?fresh=1`, { locale: 'en' }),
      )
      assert.equal(fake.requests.length, calls + 1)
      assert.equal(renewed.rememberedAt, null)
      assert.equal((await send(outsider, 'POST', `/ai/calculators/${myCalc.id}/review`, {})).status, 404)
      assert.equal(
        (await send(student, 'POST', `/ai/calculators/${myCalc.id}/rework`, { instructions: '' })).status,
        400,
      )
      assert.equal(
        (await send(outsider, 'POST', `/ai/calculators/${myCalc.id}/rework`, { instructions: 'Solve for r' }))
          .status,
        404,
      )
    })

    await t.test('topic hubs are drafted by editors of the course', async () => {
      await api.addMember(student, course.id, outsider, 'viewer')
      const draft = (actor: typeof student) =>
        send(actor, 'POST', '/ai/topic-hub', { courseId: course.id, topic: 'Hohmann transfer' })
      assert.equal((await draft(outsider)).status, 403)
    })

    await t.test(
      'Review & polish can review chosen sections; a part too long for one review is refused before calling Claude',
      async () => {
        const p = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
        const h = (id: string, text: string) => ({
          type: 'heading',
          attrs: { level: 2, id },
          content: [{ type: 'text', text }],
        })
        const page = await api.createPage(student, {
          courseId: course.id,
          title: 'Kepler’s laws',
          content: [
            h('h-kepler', 'Kepler'),
            p('First law text.'),
            h('h-second', 'Second law'),
            p('Equal areas text.'),
          ],
        })
        const review = (body: Record<string, unknown>) =>
          send(student, 'POST', `/ai/pages/${page.id}/review`, body)
        const calls = fake.requests.length
        const result = await ok<{
          review: {
            findings: string[]
            content: { content: { content?: { text?: string }[] }[] }
            sections: { id: string }[]
          }
        }>(review({ sections: ['h-second'] }))
        const sent = lastContent(fake.requests[calls] as Anthropic.MessageCreateParams)
        assert.match(sent, /Equal areas text/)
        assert.doesNotMatch(sent, /First law text/, 'Only the section is sent')
        assert.deepEqual(
          result.review.sections.map((x) => x.id),
          ['h-second'],
        )
        assert.deepEqual(
          result.review.content.content.map((b) => b.content?.[0]?.text),
          ['Kepler', 'First law text.', 'Second law', 'Second law, reworded.'],
          'The revised section is put back into the whole page',
        )
        assert.equal((await review({ sections: ['no-such-heading'] })).status, 404)

        // Neighbouring sections that fit together share one call.
        const both = fake.requests.length
        const together = await ok<{ review: { sections: { id: string }[] } }>(
          review({ sections: ['h-second', 'h-kepler'] }),
        )
        assert.equal(fake.requests.length - both, 1, 'One call for both')
        assert.deepEqual(
          together.review.sections.map((x) => x.id),
          ['h-kepler', 'h-second'],
        )

        // A section too long for one review is reported, without a call, while the others are reviewed.
        const mixed = await api.createPage(student, {
          courseId: course.id,
          title: 'Mixed',
          content: [
            h('h-kepler', 'Kepler'),
            p('First law text.'),
            h('h-huge', 'Huge'),
            ...Array.from({ length: 300 }, (_, i) => p(`Paragraph ${i} `.repeat(30))),
          ],
        })
        const mixedCalls = fake.requests.length
        const partial = await ok<{ review: { findings: string[]; sections: { id: string }[] } }>(
          send(student, 'POST', `/ai/pages/${mixed.id}/review`, { sections: ['h-kepler', 'h-huge'] }),
        )
        assert.equal(fake.requests.length - mixedCalls, 1, 'Only the section that fits is sent')
        assert.deepEqual(
          partial.review.sections.map((x) => x.id),
          ['h-kepler'],
        )
        assert.ok(partial.review.findings.some((f) => /^Not reviewed: “Huge”\. .*too long/.test(f)))
        const allTooLong = await send(student, 'POST', `/ai/pages/${mixed.id}/review`, {
          sections: ['h-huge'],
        })
        assert.equal(allTooLong.status, 413)
        assert.equal(fake.requests.length - mixedCalls, 1, 'Still no call for a part too long')

        const long = await api.createPage(student, {
          courseId: course.id,
          title: 'Very long',
          content: Array.from({ length: 300 }, (_, i) => p(`Paragraph ${i} `.repeat(30))),
        })
        const before = fake.requests.length
        const refused = await send(student, 'POST', `/ai/pages/${long.id}/review`, {})
        assert.equal(refused.status, 413)
        assert.match(((await refused.json()) as { error: string }).error, /one section at a time/)
        assert.equal(fake.requests.length, before, 'Claude is not called')
      },
    )

    await t.test('the daily budget stops a user before the answer starts', async () => {
      const spender = await api.signup('spender')
      await db.insert(schema.claudeApiCalls).values({
        userId: spender.id,
        operation: 'chat',
        model: 'claude-sonnet-5-5',
        request: {},
        status: 'succeeded',
        inputTokens: 2_000_000,
        outputTokens: 0,
      })
      const calls = fake.requests.length
      assert.equal((await chat({ mode: 'ask', message: 'One more?' }, spender)).status, 429)
      assert.equal(fake.requests.length, calls, 'Claude is not called')
    })

    await t.test('deleting a session', async () => {
      assert.equal((await request(outsider, `/ai/threads/${threadId}`, { method: 'DELETE' })).status, 404)
      assert.equal((await request(student, `/ai/threads/${threadId}`, { method: 'DELETE' })).status, 204)
      assert.equal((await request(student, `/ai/threads/${threadId}`)).status, 404)
    })
  },
)
