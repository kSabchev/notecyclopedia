import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CourseProgress } from '@nc/shared'
import { startTestApi } from '../../testing/api'
import { testDatabaseUrl } from '../../testing/database'

test(
  'progress in a course: by lecture, recurring mistakes, trend',
  { skip: !testDatabaseUrl, timeout: 60_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, ok } = api
    const { practiceQuestions, rateQuestion } = await import('./lecture-quiz')
    const { courseProgress, trend } = await import('./progress')

    const ana = await api.signup('ana')
    const ben = await api.signup('ben')
    const outsider = await api.signup('outsider')
    const course = await api.courseWith(ana, 'Orbits', [[ben, 'viewer']])
    const other = await api.courseWith(ana, 'Thermo')
    const lecture = (n: number) =>
      api.createPage(ana, { courseId: course.id, title: `Lecture ${n}`, lectureNumber: n } as never)
    const [l1, l2] = [await lecture(1), await lecture(2), await lecture(3)]
    const question = async (pageId: string, text: string) => {
      const [row] = await db
        .insert(schema.quizQuestions)
        .values({ userId: ana.id, pageId, section: 'S', question: text, answer: 'A.' })
        .returning({ id: schema.quizQuestions.id })
      return row?.id as string
    }
    const q1 = await question(l1?.id as string, 'Why does the orbit close?')
    const q2 = await question(l1?.id as string, 'What is an apsis?')
    const q3 = await question(l2?.id as string, 'State the vis-viva equation.')

    const now = new Date('2026-12-20T12:00:00Z')
    const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)

    await t.test('the trend compares the share of Got it in two 14-day windows', () => {
      const w = (recentGot: number, recentAll: number, earlierGot: number, earlierAll: number) =>
        trend({ recentGot, recentAll, earlierGot, earlierAll })
      assert.equal(w(3, 3, 0, 3), 'up')
      assert.equal(w(0, 3, 3, 3), 'down')
      assert.equal(w(2, 4, 2, 4), 'steady')
      assert.equal(w(2, 2, 0, 3), null, 'too few recent attempts')
      assert.equal(w(3, 3, 0, 2), null, 'too few earlier attempts')
    })

    await t.test('lectures, recurring mistakes and lectures never practised', async () => {
      await rateQuestion(q1, ana.id, 'missed', daysAgo(3))
      await practiceQuestions(ana.id, course.id, 1, daysAgo(2))
      await rateQuestion(q1, ana.id, 'missed', daysAgo(2))
      await rateQuestion(q2, ana.id, 'got', daysAgo(2))
      // A "Not yet" recorded in another course does not count here.
      await db.insert(schema.quizAttempts).values({
        userId: ana.id,
        courseId: other.id,
        questionId: q2,
        rating: 'missed',
        createdAt: daysAgo(5),
      })
      await db.insert(schema.quizAttempts).values({
        userId: ana.id,
        courseId: other.id,
        questionId: q2,
        rating: 'missed',
        createdAt: daysAgo(4),
      })

      const progress = await courseProgress(ana.id, course.id, now)
      assert.deepEqual(
        progress.lectures.map((l) => [l.lectureNumber, l.notYet, l.gotIt, l.notRated, l.recurring]),
        [
          [1, 1, 1, 0, 1],
          [2, 0, 0, 1, 0],
        ],
      )
      assert.deepEqual(
        progress.recurring.map((m) => [m.id, m.misses, m.pageTitle, m.lectureNumber]),
        [[q1, 2, 'Lecture 1', 1]],
      )
      assert.deepEqual(progress.neverPractised, [3])
    })

    await t.test('a lecture improving over four weeks shows up', async () => {
      const rows = [
        ...[20, 18, 16].map((n) => ({ rating: 'missed' as const, createdAt: daysAgo(n) })),
        ...[6, 4, 1].map((n) => ({ rating: 'got' as const, createdAt: daysAgo(n) })),
      ]
      await db
        .insert(schema.quizAttempts)
        .values(rows.map((r) => ({ ...r, userId: ana.id, courseId: course.id, questionId: q3 })))
      const progress = await courseProgress(ana.id, course.id, now)
      assert.equal(progress.lectures.find((l) => l.lectureNumber === 2)?.trend, 'up')
      assert.equal(progress.lectures.find((l) => l.lectureNumber === 1)?.trend, null, 'too few attempts')
    })

    await t.test('only your own progress, and only with course access', async () => {
      const path = `/study/progress?courseId=${course.id}`
      const mine = await ok<CourseProgress>(request(ana, path))
      assert.equal(mine.recurring.length, 1)
      const theirs = await ok<CourseProgress>(request(ben, path))
      assert.deepEqual(theirs.lectures, [], "a classmate sees none of Ana's questions")
      assert.deepEqual(theirs.neverPractised, [1, 2, 3])
      assert.equal((await request(outsider, path)).status, 404)
      assert.equal((await request(ana, '/study/progress?courseId=nope')).status, 400)
      assert.equal((await api.send(ana, 'DELETE', `/courses/${course.id}/members/${ben.id}`)).status, 204)
      assert.equal((await request(ben, path)).status, 404, 'after removal')
    })
  },
)
