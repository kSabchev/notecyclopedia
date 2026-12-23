import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { StudyPick } from '@nc/shared'
import { startTestApi } from '../../testing/api'
import { testDatabaseUrl } from '../../testing/database'

test(
  'rating attempts per course, and suggestions from them without AI',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema } = api
    const { eq } = api.orm
    const { practiceQuestions, rateQuestion } = await import('./lecture-quiz')
    const { studyPicks } = await import('./study-picks')

    const ana = await api.signup('ana')
    const ben = await api.signup('ben')
    const course = await api.courseWith(ana, 'Astrodynamics', [[ben, 'viewer']])
    const lecture = async (n: number) =>
      api.createPage(ana, { courseId: course.id, title: `Lecture ${n} notes`, lectureNumber: n } as never)
    const [l1, l2, l3] = [await lecture(1), await lecture(2), await lecture(3)]
    const question = async (userId: string, pageId: string) => {
      const [row] = await db
        .insert(schema.quizQuestions)
        .values({ userId, pageId, section: 'S', question: 'Why?', answer: 'Because.' })
        .returning({ id: schema.quizQuestions.id })
      return row?.id as string
    }
    const [q1, q2, q3, benQ] = [
      await question(ana.id, l1.id),
      await question(ana.id, l1.id),
      await question(ana.id, l2.id),
      await question(ben.id, l1.id),
    ]

    const start = new Date('2026-12-01T12:00:00Z')
    const day = (n: number) => new Date(start.getTime() + n * 86_400_000)
    const date = (n: number) => day(n).toISOString().slice(0, 10)
    const picks = (userId: string, n: number) => studyPicks(userId, date(n), day(n))
    const brief = (list: StudyPick[]) => list.map((p) => [p.kind, p.lectureNumber, p.count])
    const attempts = (questionId: string) =>
      db
        .select({ rating: schema.quizAttempts.rating, courseId: schema.quizAttempts.courseId })
        .from(schema.quizAttempts)
        .where(eq(schema.quizAttempts.questionId, questionId))

    await t.test('saved questions never tried are suggested; each student sees their own', async () => {
      assert.deepEqual(brief(await picks(ana.id, 0)), [
        ['unrated', 1, 2],
        ['unrated', 2, 1],
      ])
      assert.deepEqual(brief(await picks(ben.id, 0)), [['unrated', 1, 1]])
      const first = (await picks(ana.id, 0))[0]
      assert.equal(first?.pageId, l1.id, 'the lecture page to open')
      assert.equal(first?.courseName, 'Astrodynamics')
    })

    await t.test('one attempt per round: changing your mind replaces it, clearing removes it', async () => {
      await rateQuestion(q1, ana.id, 'missed', day(0))
      assert.deepEqual(await attempts(q1), [{ rating: 'missed', courseId: course.id }])
      await rateQuestion(q1, ana.id, 'got', day(0))
      assert.deepEqual(await attempts(q1), [{ rating: 'got', courseId: course.id }])
      await rateQuestion(q1, ana.id, null, day(0))
      assert.deepEqual(await attempts(q1), [])
      await rateQuestion(q1, ana.id, 'missed', day(0))
      assert.equal((await attempts(q1)).length, 1)
    })

    await t.test("a round ends at midnight in the student's time zone, not UTC", async () => {
      // 23:30 and 00:30 in Sofia are one UTC day but two local days: two attempts.
      await rateQuestion(q2, ana.id, 'got', new Date('2026-11-20T21:30:00Z'), 'Europe/Sofia')
      await rateQuestion(q2, ana.id, 'got', new Date('2026-11-20T22:30:00Z'), 'Europe/Sofia')
      assert.equal((await attempts(q2)).length, 2)
      // In UTC the same two moments are one day: the second replaces the first.
      await rateQuestion(q2, ana.id, 'got', new Date('2026-11-21T21:30:00Z'), 'UTC')
      await rateQuestion(q2, ana.id, 'missed', new Date('2026-11-21T22:30:00Z'), 'UTC')
      assert.deepEqual((await attempts(q2)).length, 3)
      // Back to not tried, so the suggestions below start from a clean slate for q2.
      await db.delete(schema.quizAttempts).where(eq(schema.quizAttempts.questionId, q2))
      await db
        .update(schema.quizQuestions)
        .set({ rating: null, ratedAt: null, gotCount: 0, confirmedAt: null })
        .where(eq(schema.quizQuestions.id, q2))
    })

    await t.test('missed twice is a recurring mistake, suggested first', async () => {
      assert.deepEqual(brief(await picks(ana.id, 0)), [
        ['missed', 1, 1],
        ['unrated', 2, 1],
      ])
      await practiceQuestions(ana.id, course.id, 1, day(1))
      await rateQuestion(q1, ana.id, 'missed', day(1))
      assert.equal((await attempts(q1)).length, 2)
      assert.deepEqual(brief(await picks(ana.id, 1)), [
        ['recurring', 1, 1],
        ['unrated', 2, 1],
      ])
    })

    await t.test('a known question is suggested again once its rest has ended', async () => {
      await rateQuestion(q3, ana.id, 'got', day(1))
      assert.deepEqual(brief(await picks(ana.id, 2)), [['recurring', 1, 1]])
      assert.deepEqual(brief(await picks(ana.id, 5)), [
        ['recurring', 1, 1],
        ['due', 2, 1],
      ])
    })

    await t.test(
      'with an exam ahead, lectures without questions are suggested, nearest exam first',
      async () => {
        await db
          .insert(schema.examPlans)
          .values({ userId: ana.id, courseId: course.id, title: 'Final', examDate: date(20) })
        const list = await picks(ana.id, 5)
        assert.deepEqual(brief(list), [
          ['recurring', 1, 1],
          ['due', 2, 1],
          ['unpractised', 3, 0],
        ])
        assert.ok(list.every((p) => p.examDate === date(20)))
        assert.equal(list[2]?.pageId, l3.id)
        assert.deepEqual(await picks(ana.id, 5), list, 'the same data gives the same suggestions')
        assert.deepEqual(
          brief(await picks(ben.id, 5)),
          [['unrated', 1, 1]],
          "a classmate's plan and ratings change nothing",
        )
      },
    )

    await t.test('with nothing rated or saved, a place to start', async () => {
      const cleo = await api.signup('cleo')
      const own = await api.courseWith(cleo, 'Thermodynamics')
      const page = await api.createPage(cleo, { courseId: own.id, title: 'Heat', lectureNumber: 2 } as never)
      const list = await studyPicks(cleo.id, date(0), day(0))
      assert.deepEqual(brief(list), [['start', 2, 0]])
      assert.equal(list[0]?.pageId, page.id)
    })

    await t.test('after course access is removed, attempts are kept but nothing is suggested', async () => {
      await rateQuestion(benQ, ben.id, 'missed', day(0))
      assert.deepEqual(brief(await picks(ben.id, 0)), [['missed', 1, 1]])
      const removed = await api.send(ana, 'DELETE', `/courses/${course.id}/members/${ben.id}`)
      assert.equal(removed.status, 204)
      assert.deepEqual(await picks(ben.id, 0), [])
      assert.equal((await attempts(benQ)).length, 1)
    })

    await t.test('the route answers for the signed-in student only', async () => {
      const list = await api.ok<StudyPick[]>(api.request(ana, '/study/picks'))
      assert.ok(list.length > 0 && list.every((p) => p.courseId === course.id))
      assert.deepEqual(await api.ok<StudyPick[]>(api.request(ben, '/study/picks')), [])
    })
  },
)
