import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../../testing/api'
import { testDatabaseUrl } from '../../testing/database'

test(
  '"Got it" rests 3, 7, 14, then 30 days as it is known again; "Not yet" starts over',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema } = api
    const { eq } = api.orm
    const { practiceQuestions, rateQuestion, gotItRestDays } = await import('./lecture-quiz')
    const student = await api.signup('student')
    const course = await api.courseWith(student, 'Astrodynamics')
    const page = await api.createPage(student, {
      courseId: course.id,
      title: 'Kepler',
      lectureNumber: 1,
    } as never)
    const [question] = await db
      .insert(schema.quizQuestions)
      .values({
        userId: student.id,
        pageId: page.id,
        section: 'Kepler',
        question: 'Why?',
        answer: 'Because.',
      })
      .returning({ id: schema.quizQuestions.id })
    const id = question?.id as string

    const start = new Date('2026-12-01T12:00:00Z')
    const day = (n: number) => new Date(start.getTime() + n * 86_400_000)
    const shown = async (at: Date) => (await practiceQuestions(student.id, course.id, null, at)).length === 1
    const count = async () =>
      (await db.select().from(schema.quizQuestions).where(eq(schema.quizQuestions.id, id)))[0]?.gotCount

    assert.deepEqual([1, 2, 3, 4, 9].map(gotItRestDays), [3, 7, 14, 30, 30])

    // Shown, known: away for 3 days. Marking it again in the same round changes nothing.
    assert.ok(await shown(day(0)))
    await rateQuestion(id, student.id, 'got', day(0))
    await rateQuestion(id, student.id, null, day(0))
    await rateQuestion(id, student.id, 'got', day(0))
    assert.equal(await count(), 1)
    assert.ok(!(await shown(day(2))))
    assert.ok(await shown(day(3.1)))

    // Known again after being shown again: 7 days, then 14, then 30, and 30 after that.
    let at = 3.1
    for (const [n, rest] of [
      [2, 7],
      [3, 14],
      [4, 30],
      [5, 30],
    ] as const) {
      await rateQuestion(id, student.id, 'got', day(at))
      assert.equal(await count(), n)
      assert.ok(!(await shown(day(at + rest - 0.5))), `still resting before ${rest} days`)
      assert.ok(await shown(day(at + rest + 0.1)), `back after ${rest} days`)
      at += rest + 0.1
    }

    // Not yet: back at once, and the next "Got it" rests 3 days again.
    await rateQuestion(id, student.id, 'missed', day(at))
    assert.equal(await count(), 0)
    assert.ok(await shown(day(at)))
    await rateQuestion(id, student.id, 'got', day(at))
    assert.equal(await count(), 1)
    assert.ok(!(await shown(day(at + 2.5))))
    assert.ok(await shown(day(at + 3.1)))
  },
)
