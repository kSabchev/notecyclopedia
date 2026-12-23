import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'backups keep your saved questions, ratings and attempts; packs leave them out',
  { skip: !testDatabaseUrl, timeout: 90_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, ok } = api
    const { and, eq, inArray } = api.orm
    const { rateQuestion, practiceQuestions, listQuestions } = await import('../services/study/lecture-quiz')

    const ana = await api.signup('ana')
    const course = await api.courseWith(ana, 'Orbits')
    const page = await api.createPage(ana, {
      courseId: course.id,
      title: 'Kepler',
      lectureNumber: 1,
    } as never)
    const shared = await ok<{ courseQuestionId: string }>(
      api.send(ana, 'POST', '/lectures/course-questions', {
        pageId: page.id,
        question: 'State the third law.',
        answer: 'T² ∝ a³',
      }),
      201,
    )
    assert.ok(shared.courseQuestionId)
    const [own] = await db
      .insert(schema.quizQuestions)
      .values({
        userId: ana.id,
        pageId: page.id,
        section: 'Kepler',
        question: 'What is an apsis?',
        answer: 'A point.',
      })
      .returning({ id: schema.quizQuestions.id })
    const ownId = own?.id as string
    const copy = (await listQuestions(ana.id, course.id)).find((q) => q.courseQuestionId)
    assert.ok(copy, 'the editor has a copy of the course question')

    const day = (n: number) => new Date(Date.UTC(2026, 11, 1 + n, 10))
    await rateQuestion(ownId, ana.id, 'missed', day(0))
    await practiceQuestions(ana.id, course.id, 1, day(1))
    await rateQuestion(ownId, ana.id, 'missed', day(1))
    await rateQuestion(copy.id, ana.id, 'got', day(1))

    const form = (blob: Blob) => {
      const body = new FormData()
      body.set('archive', blob, 'backup.zip')
      return body
    }
    const exported = await request(ana, '/backup/export')
    assert.equal(exported.status, 200)
    const archive = await exported.blob()

    await t.test('the preview counts them', async () => {
      const preview = await ok<{ savedQuestions: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(archive) }),
      )
      assert.equal(preview.savedQuestions, 2)
    })

    await t.test('restoring brings back ratings and attempts, in the restored course', async () => {
      const result = await ok<{ savedQuestions: number }>(
        request(ana, '/backup/import', { method: 'POST', body: form(archive) }),
      )
      assert.equal(result.savedQuestions, 2)
      const [restored] = await db
        .select({ id: schema.courses.id })
        .from(schema.courses)
        .innerJoin(schema.courseMembers, eq(schema.courseMembers.courseId, schema.courses.id))
        .where(and(eq(schema.courseMembers.userId, ana.id), eq(schema.courses.name, 'Orbits')))
        .orderBy(schema.courses.createdAt)
        .offset(1)
      const newCourse = restored?.id as string
      assert.ok(newCourse && newCourse !== course.id)

      const questions = await listQuestions(ana.id, newCourse)
      assert.equal(questions.length, 2, 'syncing does not add a second copy of the course question')
      const ownBack = questions.find((q) => q.question === 'What is an apsis?')
      const copyBack = questions.find((q) => q.courseQuestionId)
      assert.equal(ownBack?.rating, 'missed')
      assert.equal(copyBack?.rating, 'got')
      const [linked] = await db
        .select({ pageId: schema.courseQuestions.pageId })
        .from(schema.courseQuestions)
        .where(eq(schema.courseQuestions.id, copyBack?.courseQuestionId as string))
      const [newPage] = await db
        .select({ courseId: schema.pages.courseId })
        .from(schema.pages)
        .where(eq(schema.pages.id, linked?.pageId as string))
      assert.equal(newPage?.courseId, newCourse, 'the copy points at the restored course question')

      const attempts = await db
        .select({ courseId: schema.quizAttempts.courseId, rating: schema.quizAttempts.rating })
        .from(schema.quizAttempts)
        .where(inArray(schema.quizAttempts.questionId, [ownBack?.id as string, copyBack?.id as string]))
      assert.equal(attempts.filter((a) => a.rating === 'missed').length, 2)
      assert.equal(attempts.length, 3)
      assert.ok(attempts.every((a) => a.courseId === newCourse))
    })

    await t.test('a course pack has none', async () => {
      const pack = await request(ana, `/backup/pack/${course.id}`)
      assert.equal(pack.status, 200)
      const preview = await ok<{ savedQuestions: number; courseQuestions: number }>(
        request(ana, '/backup/preview', { method: 'POST', body: form(await pack.blob()) }),
      )
      assert.equal(preview.savedQuestions, 0)
      assert.equal(preview.courseQuestions, 1)
    })
  },
)
