import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { MockExamQuestion } from '@nc/shared'
import type { PlanReviewData } from '@nc/study'
import { startTestApi } from '../../testing/api'
import { testDatabaseUrl } from '../../testing/database'

test(
  'plan review: the exam scope kept with the plan, and what your practice says about its lectures',
  { skip: !testDatabaseUrl, timeout: 90_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, send, ok } = api
    const { eq } = api.orm
    const { generateExamPlan } = await import('./exam-plan')
    const { planReview } = await import('./plan-review')
    const { recordPracticeResult } = await import('./practice-results')

    const ana = await api.signup('ana')
    const ben = await api.signup('ben')
    const course = await api.courseWith(ana, 'Orbits', [[ben, 'viewer']])
    const pages: string[] = []
    for (const n of [1, 2, 3])
      pages.push(
        (await api.createPage(ana, { courseId: course.id, title: `Lecture ${n}`, lectureNumber: n })).id,
      )
    const fakePlan = (async () => ({
      stop_reason: 'tool_use',
      content: [
        {
          type: 'tool_use',
          id: 'plan',
          name: 'propose_revision_plan',
          input: { title: 'Exam', days: [{ day: 1, items: [{ ref: 'P1', focus: 'Read' }] }] },
        },
      ],
    })) as unknown as Parameters<typeof generateExamPlan>[1]
    const make = (userId: string, scope?: string[]) =>
      generateExamPlan(
        {
          userId,
          courseId: course.id,
          courseName: 'Orbits',
          examDate: '2026-12-30',
          today: '2026-12-24',
          minutesPerDay: 60,
          pages: scope?.map((id) => ({ id })),
        },
        fakePlan,
      )
    const review = (actor: typeof ana, id: string) =>
      ok<PlanReviewData>(request(actor, `/study/plans/${id}/review`))

    const plan = await make(ana.id, [pages[0] as string, pages[1] as string])

    await t.test(
      'part of the course is kept as the scope; all of it means pages added later count',
      async () => {
        assert.deepEqual((await review(ana, plan.id)).scopePageIds?.sort(), pages.slice(0, 2).sort())
        for (const p of [await make(ana.id, pages), await make(ana.id)])
          assert.equal((await review(ana, p.id)).scopePageIds, null)
      },
    )

    await t.test('only its owner, and only as a member, can read it', async () => {
      assert.equal((await request(ben, `/study/plans/${plan.id}/review`)).status, 404)
      const his = await make(ben.id)
      await review(ben, his.id)
      assert.equal((await send(ana, 'DELETE', `/courses/${course.id}/members/${ben.id}`)).status, 204)
      assert.equal((await request(ben, `/study/plans/${his.id}/review`)).status, 404)
    })

    await t.test('signals: repeated mistakes, the latest mock exam and wrong practice', async () => {
      assert.deepEqual((await review(ana, plan.id)).signals, [])
      const now = new Date()
      const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)
      const [q] = await db
        .insert(schema.quizQuestions)
        .values({
          userId: ana.id,
          pageId: pages[0] as string,
          section: 'S',
          question: 'Q?',
          answer: 'A.',
          rating: 'missed',
        })
        .returning({ id: schema.quizQuestions.id })
      await db.insert(schema.quizAttempts).values(
        [3, 1].map((n) => ({
          userId: ana.id,
          courseId: course.id,
          questionId: q?.id as string,
          rating: 'missed' as const,
          createdAt: daysAgo(n),
        })),
      )
      const calculator = await api.createCalculator(ana, 'Speed', { courseId: course.id, lectureNumber: 3 })
      await recordPracticeResult(ana.id, calculator.id, false, daysAgo(2))
      await recordPracticeResult(ana.id, calculator.id, false, daysAgo(1))
      const question = (id: string, lectureNumber: number | null) =>
        ({ id, lectureNumber, question: 'Q' }) as MockExamQuestion
      const [a, b, c] = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()]
      const exam = {
        userId: ana.id,
        courseId: course.id,
        minutes: 30,
        questions: [question(a, 2), question(b, 2), question(c, null)],
      }
      await db.insert(schema.mockExams).values([
        // An older exam does not count once there is a newer one, nor does one still being written.
        {
          ...exam,
          startedAt: daysAgo(6),
          submittedAt: daysAgo(6),
          results: {
            [a]: { grade: 'incorrect', feedback: null },
            [b]: { grade: 'incorrect', feedback: null },
          },
        },
        {
          ...exam,
          startedAt: daysAgo(4),
          submittedAt: daysAgo(4),
          results: {
            [a]: { grade: 'partly', feedback: 'x' },
            [b]: { grade: 'incorrect', feedback: 'x', override: 'correct' },
            [c]: { grade: 'incorrect', feedback: 'x' },
          },
        },
        { ...exam, startedAt: now },
      ])
      assert.deepEqual((await review(ana, plan.id)).signals, [
        { lectureNumber: 1, recurring: 1, mockMissed: 0, practiceWrong: 0 },
        { lectureNumber: 2, recurring: 0, mockMissed: 1, practiceWrong: 0 },
        { lectureNumber: 3, recurring: 0, mockMissed: 0, practiceWrong: 2 },
      ])
      const row = { courseId: course.id, scopePageIds: null }
      const later = await planReview(ana.id, row, new Date(now.getTime() + 20 * 86_400_000))
      assert.deepEqual(
        later.signals.map((s) => s.lectureNumber),
        [1],
        'old exams and practice no longer count',
      )
      await db.delete(schema.quizQuestions).where(eq(schema.quizQuestions.userId, ana.id))
    })
  },
)
