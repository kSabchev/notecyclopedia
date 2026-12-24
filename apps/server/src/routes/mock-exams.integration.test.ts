import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CourseProgress, MockExam, MockExamOptions, MockExamSummary } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

test(
  'mock exams: drawn, answered against the clock, graded once on submit, reviewed and backed up',
  { skip: !testDatabaseUrl, timeout: 120_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    let failing = false
    let wait: Promise<void> | null = null
    const grade = (request: { messages: { content: unknown }[] }) => {
      const prompt = String(request.messages[0]?.content)
      const numbers = [...prompt.matchAll(/<question n="(\d+)">/g)].map((m) => Number(m[1]))
      return {
        tools: [
          {
            name: 'grade_mock_exam',
            input: {
              grades: failing
                ? []
                : numbers.map((number) => ({
                    number,
                    // Answers written as "right …" are correct in this stand-in.
                    grade: new RegExp(
                      `<question n="${number}">(?:(?!</question>)[\\s\\S])*<student_answer>right`,
                    ).test(prompt)
                      ? 'correct'
                      : 'partly',
                    feedback: `Feedback ${number}`,
                  })),
            },
          },
        ],
      }
    }
    const fake = await fakeClaude(t, grade)
    const api = await startTestApi(t, testDatabaseUrl, { env: claudeEnv(fake) })
    const { db, schema, request, send, ok } = api
    const { eq } = api.orm
    const service = await import('../services/study/mock-exams')
    const { createMessage } = await import('../services/claude-client')

    const ana = await api.signup('ana')
    const ben = await api.signup('ben')
    const eve = await api.signup('eve')
    const course = await api.courseWith(ana, 'Orbits', [[ben, 'viewer']])
    const paragraph = (text: string) => [{ type: 'paragraph', content: [{ type: 'text', text }] }]
    const page = (title: string, lectureNumber: number, text: string, extra = {}) =>
      api.createPage(ana, { courseId: course.id, title, lectureNumber, content: paragraph(text), ...extra })
    const kepler = await page('Kepler', 1, 'The line sweeps equal areas in equal times.')
    const hohmann = await page('Hohmann', 2, 'A transfer uses two burns.')
    const secret = await page('Secret', 3, 'SECRET-HIDDEN-TEXT', { aiVisible: false })
    const question = async (userId: string, pageId: string, text: string) => {
      const [row] = await db
        .insert(schema.quizQuestions)
        .values({ userId, pageId, section: 'S', question: text, answer: `Answer to ${text}`, rating: 'got' })
        .returning({ id: schema.quizQuestions.id })
      return row?.id as string
    }
    await question(ana.id, kepler.id, 'State the area law')
    await question(ana.id, hohmann.id, 'How many burns?')
    await question(ana.id, secret.id, 'SECRET-QUESTION')
    await question(ben.id, kepler.id, 'BEN-QUESTION')
    const calculator = await api.createCalculator(ana, 'Circular speed', {
      courseId: course.id,
      lectureNumber: 2,
    })
    await api.createCalculator(ana, 'Another course', {})
    // A past exam problem of lecture 1 that Ana linked her calculator to.
    const exam = await ok<{ problems: { id: string }[] }>(
      send(ana, 'POST', '/past-exams', {
        courseId: course.id,
        title: 'June 2025',
        takenOn: null,
        fileId: null,
        problems: [{ label: '2b', lectureNumber: 1, pageId: null }],
      }),
      201,
    )
    const [problem] = await db.select().from(schema.pastExamProblems)
    assert.ok(exam && problem)
    const [mine] = await db
      .select({ id: schema.pastExamProblems.id })
      .from(schema.pastExamProblems)
      .innerJoin(schema.pastExams, eq(schema.pastExams.id, schema.pastExamProblems.examId))
      .where(eq(schema.pastExams.courseId, course.id))
    await db
      .insert(schema.pastExamCalculators)
      .values({ problemId: mine?.id as string, userId: ana.id, calculatorId: calculator.id })

    const start = (body = {}) =>
      ok<MockExam>(
        send(ana, 'POST', '/mock-exams', {
          courseId: course.id,
          lectures: null,
          count: 10,
          minutes: 30,
          ...body,
        }),
        201,
      )
    const answer = (examId: string, questionId: string, text: string, actor = ana) =>
      send(actor, 'PUT', `/mock-exams/${examId}/answers/${questionId}`, { answer: text })

    await t.test('options count your own questions on visible pages and your calculators', async () => {
      const options = await ok<MockExamOptions>(request(ana, `/mock-exams/options?courseId=${course.id}`))
      assert.deepEqual(options.lectures, [
        { lectureNumber: 1, questions: 1, calculators: 1, pastExamQuestions: 0, pastExamProblems: 1 },
        { lectureNumber: 2, questions: 1, calculators: 0, pastExamQuestions: 0, pastExamProblems: 0 },
      ])
      assert.equal(options.aiConfigured, true)
      assert.ok(options.costPerQuestion === null || options.costPerQuestion > 0)
      assert.equal((await request(eve, `/mock-exams/options?courseId=${course.id}`)).status, 404)
      assert.equal((await request(ana, '/mock-exams/options?courseId=nope')).status, 400)
    })

    let current: MockExam
    await t.test('starting draws from the scope, without AI and without the answers', async () => {
      current = await start()
      assert.equal(current.questions.length, 3)
      const text = JSON.stringify(current)
      assert.ok(!text.includes('SECRET') && !text.includes('BEN-QUESTION') && !text.includes('Answer to'))
      assert.ok(current.questions.every((q) => q.expected === null && q.computed === null))
      const calculation = current.questions.find((q) => q.calculation)
      assert.equal(calculation?.calculation?.like, 'June 2025, 2b')
      assert.equal(calculation?.lectureNumber, 1)
      const scoped = await start({ lectures: [2] })
      assert.deepEqual(
        scoped.questions.map((q) => q.question),
        ['How many burns?'],
      )
      assert.equal((await send(ana, 'DELETE', `/mock-exams/${scoped.id}`)).status, 204)
      const post = (actor: typeof ana, body: object) =>
        send(actor, 'POST', '/mock-exams', {
          courseId: course.id,
          lectures: null,
          count: 5,
          minutes: 30,
          ...body,
        })
      assert.equal((await post(ana, { lectures: [9] })).status, 400, 'nothing in scope')
      assert.equal((await post(ana, { count: 31 })).status, 400)
      assert.equal((await post(ana, { minutes: 1 })).status, 400)
      assert.equal((await post(eve, {})).status, 404)
      assert.equal(fake.requests.length, 0)
    })

    await t.test('answers are saved one at a time, by their owner, until the time is up', async () => {
      const [a, b, c] = current.questions as [
        MockExam['questions'][0],
        MockExam['questions'][0],
        MockExam['questions'][0],
      ]
      // Two saves at once keep both.
      const saved = await Promise.all([
        answer(current.id, a.id, 'first'),
        answer(current.id, b.id, "it's 7.5 \"km/s\" \\ 'x'"),
      ])
      assert.deepEqual(
        saved.map((r) => r.status),
        [204, 204],
      )
      let row = await ok<MockExam>(request(ana, `/mock-exams/${current.id}`))
      assert.deepEqual(row.answers, { [a.id]: 'first', [b.id]: "it's 7.5 \"km/s\" \\ 'x'" })
      assert.equal((await answer(current.id, a.id, 'x', ben)).status, 404)
      assert.equal((await request(ben, `/mock-exams/${current.id}`)).status, 404)
      assert.equal((await send(ben, 'POST', `/mock-exams/${current.id}/submit`, {})).status, 404)
      assert.equal((await send(ben, 'DELETE', `/mock-exams/${current.id}`)).status, 404)
      assert.equal((await answer(current.id, crypto.randomUUID(), 'x')).status, 404)
      assert.equal((await answer(current.id, a.id, 'x'.repeat(4001))).status, 400)
      const end = new Date(current.startedAt).getTime() + 30 * 60_000
      await service.saveMockAnswer(current.id, ana.id, c.id, 'last second', new Date(end + 10_000))
      await assert.rejects(
        service.saveMockAnswer(current.id, ana.id, c.id, 'too late', new Date(end + 60_000)),
        /time for this exam is up/,
      )
      row = await ok<MockExam>(request(ana, `/mock-exams/${current.id}`))
      assert.equal(row.answers[c.id], 'last second')
      assert.equal(
        (
          await send(ana, 'PUT', `/mock-exams/${current.id}/verdicts/${a.id}`, {
            grade: 'correct',
          })
        ).status,
        409,
        'no verdicts before submitting',
      )
    })

    await t.test('a failed grading keeps the answers, and can be sent again', async () => {
      const [a, b, c] = current.questions.map((q) => q.id) as [string, string, string]
      await answer(current.id, a, 'right because')
      await answer(current.id, b, 'something else')
      await answer(current.id, c, '')
      failing = true
      assert.equal(
        (await send(ana, 'POST', `/mock-exams/${current.id}/submit`, { locale: 'en' })).status,
        502,
      )
      const kept = await ok<MockExam>(request(ana, `/mock-exams/${current.id}`))
      assert.ok(kept.submittedAt && !kept.gradedAt)
      assert.equal(kept.answers[a], 'right because')
      assert.ok(
        kept.questions.every((q) => q.expected),
        'the saved answers show once submitted',
      )
      assert.equal((await answer(current.id, a, 'changed')).status, 409, 'final once submitted')
      // Marked by hand while grading was down: that verdict stays.
      await ok(send(ana, 'PUT', `/mock-exams/${current.id}/verdicts/${b}`, { grade: 'incorrect' }))
      failing = false
    })

    await t.test('one request grades the answers; a second submit is not paid for', async () => {
      const [a, b, c] = current.questions.map((q) => q.id) as [string, string, string]
      const before = fake.requests.length
      const graded = await ok<MockExam>(
        send(ana, 'POST', `/mock-exams/${current.id}/submit`, { locale: 'en' }),
      )
      assert.equal(fake.requests.length, before + 1)
      const prompt = String(fake.requests.at(-1)?.messages[0]?.content)
      assert.equal((prompt.match(/<question n=/g) ?? []).length, 2, 'the empty answer is not sent')
      assert.ok(prompt.includes('right because') && !prompt.includes('SECRET'))
      const asked = current.questions.filter((q) => q.id !== c)
      for (const q of asked)
        if (q.calculation) assert.match(prompt, /<computed>Speed = [\d.]+ km\/s<\/computed>/)
        else assert.ok(prompt.includes(`<expected_answer>Answer to ${q.question}</expected_answer>`))
      if (asked.some((q) => q.question === 'State the area law'))
        assert.ok(prompt.includes('The line sweeps equal areas'), 'with the passage it comes from')
      assert.equal(graded.results[a]?.grade, 'correct')
      assert.equal(graded.results[b]?.grade, 'partly')
      assert.equal(graded.results[b]?.override, 'incorrect')
      assert.deepEqual(graded.results[c], { grade: 'incorrect', feedback: null })
      assert.ok(graded.usage && graded.gradedAt)
      await ok(send(ana, 'POST', `/mock-exams/${current.id}/submit`, {}))
      assert.equal(fake.requests.length, before + 1)
      const back = await ok<MockExam>(
        send(ana, 'PUT', `/mock-exams/${current.id}/verdicts/${b}`, { grade: null }),
      )
      assert.equal(back.results[b]?.grade, 'partly')
      assert.equal(back.results[b]?.override, null)
      const calls = await db
        .select({ operation: schema.claudeApiCalls.operation })
        .from(schema.claudeApiCalls)
        .where(eq(schema.claudeApiCalls.userId, ana.id))
      assert.ok(calls.length && calls.every((x) => x.operation === 'mock-exam-grading'))
    })

    await t.test('two submits at once send one request', async () => {
      const racing = await start({ lectures: [2] })
      await answer(racing.id, racing.questions[0]?.id as string, 'right')
      let release = () => {}
      wait = new Promise((resolve) => {
        release = resolve
      })
      let sent = 0
      const slow: typeof createMessage = async (...args) => {
        sent++
        await wait
        return createMessage(...args)
      }
      const first = service.submitMockExam(racing.id, ana.id, 'en', slow)
      while (!sent) await new Promise((resolve) => setTimeout(resolve, 10))
      await assert.rejects(service.submitMockExam(racing.id, ana.id, 'en', slow), /being graded/)
      release()
      assert.equal((await first).results[racing.questions[0]?.id as string]?.grade, 'correct')
      assert.equal(sent, 1)
    })

    await t.test('a page hidden after the start is not sent, and is left for you to mark', async () => {
      const hidden = await start({ lectures: [2] })
      const id = hidden.questions[0]?.id as string
      await answer(hidden.id, id, 'an answer')
      await db.update(schema.pages).set({ aiVisible: false }).where(eq(schema.pages.id, hohmann.id))
      const before = fake.requests.length
      const graded = await ok<MockExam>(send(ana, 'POST', `/mock-exams/${hidden.id}/submit`, {}))
      assert.equal(fake.requests.length, before)
      assert.deepEqual(graded.results[id], { grade: null, feedback: null, ungraded: 'source' })
      assert.equal(graded.usage, null)
      await db.update(schema.pages).set({ aiVisible: true }).where(eq(schema.pages.id, hohmann.id))
    })

    await t.test('exams show in progress and never change saved-question ratings', async () => {
      const progress = await ok<CourseProgress>(request(ana, `/study/progress?courseId=${course.id}`))
      assert.equal(progress.mockExams.length, 3)
      const first = progress.mockExams.find((x) => x.id === current.id)
      assert.deepEqual(first?.score, { correct: 1, partly: 1, incorrect: 1, open: 0 })
      assert.equal(progress.recurring.length, 0)
      const ratings = await db
        .select({ rating: schema.quizQuestions.rating, servedAt: schema.quizQuestions.servedAt })
        .from(schema.quizQuestions)
        .where(eq(schema.quizQuestions.userId, ana.id))
      assert.ok(ratings.every((r) => r.rating === 'got' && r.servedAt === null))
      assert.equal((await db.select().from(schema.quizAttempts)).filter((x) => x.userId === ana.id).length, 0)
      const his = await ok<CourseProgress>(request(ben, `/study/progress?courseId=${course.id}`))
      assert.deepEqual(his.mockExams, [])
      assert.deepEqual(await ok<MockExamSummary[]>(request(ben, '/mock-exams')), [])
      assert.equal((await request(eve, `/mock-exams?courseId=${course.id}`)).status, 404)
    })

    await t.test('personal backups carry them, relinked; course packs never do', async () => {
      const form = (blob: Blob) => {
        const body = new FormData()
        body.set('archive', blob, 'backup.zip')
        return body
      }
      const archive = await (await request(ana, '/backup/export')).blob()
      const preview = await ok<{ mockExams: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(archive) }),
      )
      assert.equal(preview.mockExams, 3)
      await ok(request(ana, '/backup/import', { method: 'POST', body: form(archive) }))
      const all = await ok<MockExamSummary[]>(request(ana, '/mock-exams'))
      const restored = all.filter((x) => x.courseId !== course.id)
      assert.equal(restored.length, 3)
      const copy = restored.find((x) => x.score.correct === 1 && x.score.partly === 1)
      const full = await ok<MockExam>(request(ana, `/mock-exams/${copy?.id}`))
      assert.deepEqual(Object.values(full.answers).sort(), Object.values(await answersOf(current.id)).sort())
      const theory = full.questions.find((q) => q.pageId)
      const [target] = await db
        .select({ courseId: schema.pages.courseId })
        .from(schema.pages)
        .where(eq(schema.pages.id, theory?.pageId as string))
      assert.equal(target?.courseId, copy?.courseId, 'its questions open the restored pages')
      const pack = await request(ana, `/backup/pack/${course.id}`)
      const packed = await ok<{ mockExams: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(await pack.blob()) }),
      )
      assert.equal(packed.mockExams, 0)
    })
    async function answersOf(id: string) {
      return (await ok<MockExam>(request(ana, `/mock-exams/${id}`))).answers
    }

    await t.test('after leaving the course its exams are hidden, not deleted', async () => {
      const his = await ok<MockExam>(
        send(ben, 'POST', '/mock-exams', { courseId: course.id, lectures: null, count: 5, minutes: 10 }),
        201,
      )
      assert.equal((await send(ana, 'DELETE', `/courses/${course.id}/members/${ben.id}`)).status, 204)
      assert.equal((await request(ben, `/mock-exams/${his.id}`)).status, 404)
      assert.equal((await send(ben, 'POST', `/mock-exams/${his.id}/submit`, {})).status, 404)
      assert.deepEqual(await ok<MockExamSummary[]>(request(ben, '/mock-exams')), [])
      const kept = await db.select().from(schema.mockExams).where(eq(schema.mockExams.id, his.id))
      assert.equal(kept.length, 1)
    })
  },
)
