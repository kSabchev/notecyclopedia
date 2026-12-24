import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CalculatorSpec } from '@nc/calc'
import type { CourseProgress, PracticeResultRecorded } from '@nc/shared'
import { startTestApi } from '../../testing/api'
import { testDatabaseUrl } from '../../testing/database'

test(
  'practice problem results: recorded for your course calculators, counted in suggestions and progress',
  { skip: !testDatabaseUrl, timeout: 90_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, send, ok } = api
    const { and, eq } = api.orm
    const { recordPracticeResult } = await import('./practice-results')
    const { studyPicks } = await import('./study-picks')
    const { courseProgress } = await import('./progress')

    const ana = await api.signup('ana')
    const ben = await api.signup('ben')
    const course = await api.courseWith(ana, 'Orbits', [[ben, 'viewer']])
    for (const n of [1, 2, 3])
      await api.createPage(ana, { courseId: course.id, title: `Lecture ${n}`, lectureNumber: n } as never)
    const spec: CalculatorSpec = {
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600 },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
    }
    const calculator = async (ownerId: string, courseId: string | null, lectureNumber: number | null) => {
      const [row] = await db
        .insert(schema.calculators)
        .values({ ownerId, courseId, lectureNumber, name: spec.name, spec })
        .returning({ id: schema.calculators.id })
      return row?.id as string
    }
    const anaL2 = await calculator(ana.id, course.id, 2)
    const anaUntagged = await calculator(ana.id, null, null)
    const benL1 = await calculator(ben.id, course.id, 1)

    const now = new Date('2026-12-20T12:00:00Z')
    const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000)
    const results = (userId: string) =>
      db.select().from(schema.practiceResults).where(eq(schema.practiceResults.userId, userId))

    await t.test('the route records your own course calculators only', async () => {
      const path = '/study/practice-results'
      const recorded = await ok<PracticeResultRecorded>(
        send(ana, 'POST', path, { calculatorId: anaL2, correct: false }),
      )
      assert.deepEqual(recorded, { recorded: true })
      const [row] = await results(ana.id)
      assert.equal(row?.courseId, course.id)
      assert.equal(row?.lectureNumber, 2)
      assert.equal(row?.correct, false)
      // Untagged: nothing to count it in.
      assert.deepEqual(
        await ok<PracticeResultRecorded>(
          send(ana, 'POST', path, { calculatorId: anaUntagged, correct: true }),
        ),
        { recorded: false },
      )
      // Someone else's calculator, even in a shared course, is not found.
      assert.equal((await send(ana, 'POST', path, { calculatorId: benL1, correct: true })).status, 404)
      assert.equal((await send(ana, 'POST', path, { calculatorId: 'nope', correct: true })).status, 400)
      assert.equal((await send(ana, 'POST', path, { calculatorId: anaL2 })).status, 400)
      assert.equal((await results(ana.id)).length, 1)
      await db.delete(schema.practiceResults)
    })

    await t.test('wrong answers again and again make a suggestion, until one is right', async () => {
      await recordPracticeResult(ana.id, anaL2, false, daysAgo(20)) // too old to count
      await recordPracticeResult(ana.id, anaL2, false, daysAgo(3))
      let picks = await studyPicks(ana.id, '2026-12-20', now)
      assert.equal(
        picks.find((p) => p.kind === 'practice'),
        undefined,
        'one wrong answer in 14 days is not enough',
      )
      await recordPracticeResult(ana.id, anaL2, false, daysAgo(1))
      picks = await studyPicks(ana.id, '2026-12-20', now)
      assert.deepEqual(
        picks.map((p) => [p.kind, p.lectureNumber, p.count]),
        [['practice', 2, 2]],
      )
      // A Not yet question in the same lecture ranks lower: still one suggestion, for practice.
      const [page] = await db
        .select({ id: schema.pages.id })
        .from(schema.pages)
        .where(and(eq(schema.pages.courseId, course.id), eq(schema.pages.lectureNumber, 2)))
      const [q] = await db
        .insert(schema.quizQuestions)
        .values({
          userId: ana.id,
          pageId: page?.id as string,
          section: 'S',
          question: 'Q?',
          answer: 'A.',
          rating: 'missed',
        })
        .returning({ id: schema.quizQuestions.id })
      picks = await studyPicks(ana.id, '2026-12-20', now)
      assert.deepEqual(
        picks.map((p) => [p.kind, p.lectureNumber]),
        [['practice', 2]],
      )
      await recordPracticeResult(ana.id, anaL2, true, now)
      picks = await studyPicks(ana.id, '2026-12-20', now)
      assert.deepEqual(
        picks.map((p) => [p.kind, p.lectureNumber]),
        [['missed', 2]],
        'put right: the question reason is left',
      )
      await db.delete(schema.quizQuestions).where(eq(schema.quizQuestions.id, q?.id as string))
    })

    await t.test(
      'progress counts practice in the last 14 days; a practised lecture is not "never practised"',
      async () => {
        const progress = await courseProgress(ana.id, course.id, now)
        assert.deepEqual(
          progress.lectures.map((l) => [
            l.lectureNumber,
            l.practiceTried,
            l.practiceRight,
            l.notRated,
            l.trend,
          ]),
          [[2, 3, 1, 0, null]],
        )
        assert.deepEqual(progress.neverPractised, [1, 3])
        // Ben's own results are his: none of Ana's.
        const his = await ok<CourseProgress>(request(ben, `/study/progress?courseId=${course.id}`))
        assert.deepEqual(his.lectures, [])
      },
    )

    await t.test('a deleted calculator keeps its results', async () => {
      const temp = await calculator(ana.id, course.id, 3)
      await recordPracticeResult(ana.id, temp, true, now)
      await db.delete(schema.calculators).where(eq(schema.calculators.id, temp))
      const kept = (await results(ana.id)).filter((r) => r.lectureNumber === 3)
      assert.deepEqual(
        kept.map((r) => [r.calculatorId, r.correct]),
        [[null, true]],
      )
      assert.deepEqual((await courseProgress(ana.id, course.id, now)).neverPractised, [1])
    })

    await t.test('after leaving the course nothing is recorded and earlier results are hidden', async () => {
      await recordPracticeResult(ben.id, benL1, false, daysAgo(2))
      await recordPracticeResult(ben.id, benL1, false, daysAgo(1))
      assert.equal((await studyPicks(ben.id, '2026-12-20', now))[0]?.kind, 'practice')
      assert.equal((await send(ana, 'DELETE', `/courses/${course.id}/members/${ben.id}`)).status, 204)
      assert.deepEqual(await recordPracticeResult(ben.id, benL1, false, now), { recorded: false })
      assert.equal((await results(ben.id)).length, 2, 'kept, not deleted')
      assert.deepEqual(await studyPicks(ben.id, '2026-12-20', now), [])
      assert.equal((await request(ben, `/study/progress?courseId=${course.id}`)).status, 404)
    })

    await t.test('personal backups carry them, remapped; course packs never do', async () => {
      const form = (blob: Blob) => {
        const body = new FormData()
        body.set('archive', blob, 'backup.zip')
        return body
      }
      const archive = await (await request(ana, '/backup/export')).blob()
      const preview = await ok<{ practiceResults: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(archive) }),
      )
      assert.equal(preview.practiceResults, 5)
      const restored = await ok<{ practiceResults: number }>(
        request(ana, '/backup/import', { method: 'POST', body: form(archive) }),
      )
      assert.equal(restored.practiceResults, 5)
      const back = (await results(ana.id)).filter((r) => r.courseId !== course.id)
      assert.equal(back.length, 5)
      const newCourse = back[0]?.courseId as string
      assert.ok(back.every((r) => r.courseId === newCourse))
      const [newCalculator] = await db
        .select({ id: schema.calculators.id, courseId: schema.calculators.courseId })
        .from(schema.calculators)
        .where(eq(schema.calculators.courseId, newCourse))
      assert.deepEqual(
        [...new Set(back.map((r) => r.calculatorId))].sort(),
        [newCalculator?.id as string, null].sort(),
        'linked to the restored calculator, or none for the deleted one',
      )

      const pack = await request(ana, `/backup/pack/${course.id}`)
      const packPreview = await ok<{ practiceResults: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(await pack.blob()) }),
      )
      assert.equal(packPreview.practiceResults, 0)
    })
  },
)
