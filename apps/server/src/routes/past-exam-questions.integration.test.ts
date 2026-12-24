import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MockExam, MockExamOptions } from '@nc/shared'
import type { PastExam, PastExamsOfCourse } from '@nc/study'
import { startTestApi } from '../testing/api'
import { claudeEnv, fakeClaude } from '../testing/claude'
import { testDatabaseUrl } from '../testing/database'

test(
  'past exam problems with their text are asked in mock exams, and graded only against something saved',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const fake = await fakeClaude(t, (request) => {
      const numbers = [...String(request.messages[0]?.content).matchAll(/<question n="(\d+)">/g)]
      const grades = numbers.map((m) => ({ number: Number(m[1]), grade: 'correct', feedback: 'Good.' }))
      return { tools: [{ name: 'grade_mock_exam', input: { grades } }] }
    })
    const api = await startTestApi(t, testDatabaseUrl, { env: claudeEnv(fake) })
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const student = await api.signup('student')
    const course = await api.courseWith(owner, 'Orbits', [[student, 'viewer']])
    const page = (title: string, text: string) =>
      api.createPage(owner, {
        courseId: course.id,
        title,
        type: 'seminar',
        content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
      })
    const example = await page('Solved example', 'Halve the period of the transfer ellipse.')
    const hidden = await page('Hidden example', 'SECRET-SOLUTION')
    const texts = {
      answered: 'Find the period for $a = 7000$ km.',
      like: 'Find the transfer time.',
      bare: 'Derive the area law.',
      hidden: 'Find the phase angle.',
    }
    const exam = await ok<PastExam>(
      send(owner, 'POST', '/past-exams', {
        courseId: course.id,
        title: 'June 2025',
        problems: [
          { label: '1', lectureNumber: 1, question: texts.answered, answer: '97 minutes' },
          { label: '2a', lectureNumber: 2, question: texts.like, pageId: example.id },
          { label: '2b', lectureNumber: 2, question: texts.bare },
          { label: '3', lectureNumber: null, question: texts.hidden, pageId: hidden.id },
          { label: '4', lectureNumber: 2 },
        ],
      }),
      201,
    )

    await t.test(
      'the text is read by members, kept when left out, cleared when empty, and limited',
      async () => {
        const read = await ok<PastExam>(request(student, `/past-exams/${exam.id}`))
        assert.deepEqual(
          read.problems.map((p) => [p.question, p.answer]),
          [
            [texts.answered, '97 minutes'],
            [texts.like, ''],
            [texts.bare, ''],
            [texts.hidden, ''],
            ['', ''],
          ],
        )
        const problems = exam.problems.map(({ id, label, lectureNumber, pageId }) => ({
          id,
          label,
          lectureNumber,
          pageId,
        }))
        const save = (list: object[]) =>
          send(owner, 'PUT', `/past-exams/${exam.id}`, { title: 'June 2025', problems: list })
        // As an older client saves it.
        assert.equal((await ok<PastExam>(save(problems))).problems[0]?.question, texts.answered)
        const cleared = await ok<PastExam>(save(problems.map((p, i) => (i === 0 ? { ...p, answer: '' } : p))))
        assert.deepEqual([cleared.problems[0]?.question, cleared.problems[0]?.answer], [texts.answered, ''])
        await ok(save(problems.map((p, i) => (i === 0 ? { ...p, answer: '97 minutes' } : p))))
        assert.equal((await save([{ label: '1', lectureNumber: 1, question: 'x'.repeat(4001) }])).status, 400)
      },
    )

    await t.test('the overview has every course of yours, counts only, and no one else’s', async () => {
      const outsider = await api.signup('outsider')
      const theirs = await api.createCourse(outsider, 'Theirs')
      const second = await api.courseWith(owner, 'Second', [[student, 'viewer']])
      await api.createPage(owner, {
        courseId: second.id,
        title: 'Notes on 5',
        type: 'note',
        lectureNumber: 5,
      })
      await api.createPage(owner, {
        courseId: second.id,
        title: 'Lecture five',
        type: 'lecture',
        lectureNumber: 5,
      })
      const add = (actor: typeof owner, courseId: string, title: string, takenOn: string | null) =>
        ok(
          send(actor, 'POST', '/past-exams', {
            courseId,
            title,
            takenOn,
            problems: [{ label: '1', lectureNumber: 5 }],
          }),
          201,
        )
      await add(owner, second.id, 'Undated', null)
      await add(owner, second.id, 'Dated', '2025-01-01')
      await add(outsider, theirs.id, 'Secret exam', null)
      const answer = await request(student, '/past-exams/overview')
      const text = await answer.clone().text()
      const all = (await ok(answer)) as PastExamsOfCourse[]
      assert.deepEqual(all.map((c) => c.courseId).sort(), [course.id, second.id].sort())
      assert.ok(
        !text.includes('Secret exam') && !text.includes(texts.answered) && !text.includes('97 minutes'),
      )
      const own = all.find((c) => c.courseId === second.id)
      assert.deepEqual(
        own?.exams.map((e) => e.title),
        ['Dated', 'Undated'],
      )
      assert.deepEqual(own?.lectures, [{ lectureNumber: 5, problems: 2, exams: 2, title: 'Lecture five' }])
      const first = all.find((c) => c.courseId === course.id)
      assert.deepEqual([first?.exams[0]?.problems, first?.exams[0]?.withText, first?.untagged], [5, 4, 1])
    })

    let mock: MockExam
    await t.test('those with text are asked as they were, without their answers', async () => {
      const options = await ok<MockExamOptions>(request(student, `/mock-exams/options?courseId=${course.id}`))
      assert.deepEqual(
        options.lectures.map((l) => [l.lectureNumber, l.questions, l.pastExamQuestions, l.pastExamProblems]),
        [
          [1, 0, 1, 1],
          [2, 0, 2, 3],
          [null, 0, 1, 0],
        ],
      )
      mock = await ok<MockExam>(
        send(student, 'POST', '/mock-exams', {
          courseId: course.id,
          lectures: null,
          count: 10,
          minutes: 30,
        }),
        201,
      )
      assert.deepEqual(mock.questions.map((q) => q.question).sort(), Object.values(texts).sort())
      const first = mock.questions.find((q) => q.question === texts.answered)
      assert.equal(first?.pastExam, 'June 2025, 1')
      assert.ok(!JSON.stringify(mock).includes('97 minutes'))
    })

    await t.test(
      'each is graded against its answer or an example AI may read; others are yours',
      async () => {
        await api.db
          .update(api.schema.pages)
          .set({ aiVisible: false })
          .where(api.orm.eq(api.schema.pages.id, hidden.id))
        for (const q of mock.questions)
          assert.equal(
            (await send(student, 'PUT', `/mock-exams/${mock.id}/answers/${q.id}`, { answer: 'My answer' }))
              .status,
            204,
          )
        const graded = await ok<MockExam>(send(student, 'POST', `/mock-exams/${mock.id}/submit`, {}))
        const result = (text: string) =>
          graded.results[graded.questions.find((q) => q.question === text)?.id ?? '']
        assert.equal(result(texts.answered)?.grade, 'correct')
        assert.equal(result(texts.like)?.grade, 'correct')
        for (const text of [texts.bare, texts.hidden])
          assert.deepEqual(result(text), { grade: null, feedback: null, ungraded: 'answer' })
        assert.equal(fake.requests.length, 1)
        const prompt = String(fake.requests[0]?.messages[0]?.content)
        assert.ok(prompt.includes('<expected_answer>97 minutes</expected_answer>'))
        assert.match(prompt, /Its numbers may differ\.\)\nHalve the period/)
        assert.ok(!prompt.includes('SECRET-SOLUTION') && !prompt.includes(texts.bare))
        assert.equal(graded.questions.find((q) => q.question === texts.answered)?.expected, '97 minutes')
      },
    )

    await t.test('backups and course packs carry the text, and backups the exam', async () => {
      const restore = async (path: string, actor: typeof owner) => {
        const body = new FormData()
        body.set('archive', await (await request(actor, path)).blob(), 'backup.zip')
        const before = new Set((await ok<{ id: string }[]>(request(actor, '/courses'))).map((c) => c.id))
        await ok(request(actor, '/backup/import', { method: 'POST', body }))
        const copy = (await ok<{ id: string }[]>(request(actor, '/courses'))).find((c) => !before.has(c.id))
        const [restored] = await ok<PastExam[]>(request(actor, `/past-exams?courseId=${copy?.id}`))
        assert.deepEqual(
          restored?.problems.map((p) => [p.label, p.question, p.answer]),
          (await ok<PastExam>(request(owner, `/past-exams/${exam.id}`))).problems.map((p) => [
            p.label,
            p.question,
            p.answer,
          ]),
        )
        return copy?.id
      }
      await restore(`/backup/pack/${course.id}`, owner)
      const copy = await restore('/backup/export', student)
      const [listed] = await ok<{ id: string }[]>(request(student, `/mock-exams?courseId=${copy}`))
      const again = await ok<MockExam>(request(student, `/mock-exams/${listed?.id}`))
      assert.equal(again.questions.find((q) => q.question === texts.answered)?.pastExam, 'June 2025, 1')
      const bare = again.questions.find((q) => q.question === texts.bare)
      assert.equal(again.results[bare?.id ?? '']?.ungraded, 'answer')
    })
  },
)
