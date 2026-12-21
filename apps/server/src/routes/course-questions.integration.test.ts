import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

type Question = {
  id: string
  question: string
  answer: string
  rating: string | null
  courseQuestionId: string | null
}
type Quiz = { questions: Question[]; fromBank: boolean }

test(
  'course questions: editors share or write them, every member practises their own copy at no AI cost',
  { skip: !testDatabaseUrl, timeout: 120_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, send, ok } = api
    const { eq } = api.orm
    const professor = await api.signup('professor')
    const student = await api.signup('student')
    const classmate = await api.signup('classmate')
    const outsider = await api.signup('outsider')
    const course = await api.courseWith(professor, 'Astrodynamics', [
      [student, 'viewer'],
      [classmate, 'viewer'],
    ])
    const lecture = await api.createPage(professor, {
      courseId: course.id,
      title: 'Kepler orbits',
      lectureNumber: 1,
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Orbits are ellipses.' }] }],
    } as never)
    // The professor's own question, as a lecture quiz would have saved it.
    const [own] = await db
      .insert(schema.quizQuestions)
      .values({
        userId: professor.id,
        pageId: lecture.id,
        section: 'Kepler orbits',
        question: 'Why is the orbit an ellipse?',
        answer: 'Inverse-square gravity.',
      })
      .returning({ id: schema.quizQuestions.id })
    const list = (actor: typeof professor) =>
      ok<Question[]>(request(actor, `/lectures/quiz/questions?courseId=${course.id}`))
    const practice = (actor: typeof professor) =>
      ok<Quiz>(send(actor, 'POST', '/lectures/quiz/practice', { courseId: course.id, lectureNumber: 1 }))

    let shared = ''
    await t.test('only editors share or write course questions', async () => {
      assert.equal((await send(student, 'POST', `/lectures/quiz/questions/${own?.id}/share`)).status, 404)
      const made = await ok<{ courseQuestionId: string }>(
        send(professor, 'POST', `/lectures/quiz/questions/${own?.id}/share`),
        201,
      )
      shared = made.courseQuestionId
      assert.equal((await send(professor, 'POST', `/lectures/quiz/questions/${own?.id}/share`)).status, 409)
      const write = (actor: typeof professor) =>
        send(actor, 'POST', '/lectures/course-questions', {
          pageId: lecture.id,
          question: 'State Kepler’s third law.',
          answer: '$T^2 \\propto a^3$',
        })
      assert.equal((await write(student)).status, 403)
      assert.equal((await write(outsider)).status, 404)
      assert.equal((await write(professor)).status, 201)
      // The professor's own question became their copy: not twice in their bank.
      const mine = await list(professor)
      assert.equal(mine.length, 2)
      assert.equal(mine.find((q) => q.id === own?.id)?.courseQuestionId, shared)
    })

    await t.test('a member practises them without AI, and their ratings are their own', async () => {
      const round = await practice(student)
      assert.equal(round.fromBank, true)
      assert.deepEqual(round.questions.map((q) => q.question).sort(), [
        'State Kepler’s third law.',
        'Why is the orbit an ellipse?',
      ])
      assert.ok(round.questions.every((q) => q.courseQuestionId))
      const ellipse = round.questions.find((q) => q.question.startsWith('Why')) as Question
      assert.equal(
        (await send(student, 'PATCH', `/lectures/quiz/questions/${ellipse.id}`, { rating: 'missed' })).status,
        204,
      )
      const stats = await ok<{ courseId: string; saved: number; toRevisit: number }[]>(
        request(student, '/lectures/quiz/stats'),
      )
      assert.deepEqual(
        stats.filter((s) => s.courseId === course.id).map((s) => [s.saved, s.toRevisit]),
        [[2, 1]],
      )
      // A classmate's copies are untouched by it.
      assert.ok((await list(classmate)).every((q) => q.rating === null))
      // A course question is not the student's to delete.
      assert.equal((await send(student, 'DELETE', `/lectures/quiz/questions/${ellipse.id}`)).status, 409)
    })

    await t.test('a correction reaches every copy; ratings stay', async () => {
      assert.equal(
        (await send(student, 'PUT', `/lectures/course-questions/${shared}`, { question: 'x', answer: 'y' }))
          .status,
        403,
      )
      assert.equal(
        (
          await send(professor, 'PUT', `/lectures/course-questions/${shared}`, {
            question: 'Why is a bound orbit an ellipse?',
            answer: 'Inverse-square gravity gives conic sections; bound ones are ellipses.',
          })
        ).status,
        204,
      )
      const copy = (await list(student)).find((q) => q.courseQuestionId === shared)
      assert.equal(copy?.question, 'Why is a bound orbit an ellipse?')
      assert.equal(copy?.rating, 'missed')
    })

    await t.test('course questions travel in course packs', async () => {
      const response = await request(professor, `/backup/pack/${course.id}`)
      assert.equal(response.status, 200)
      const body = new FormData()
      body.set('archive', new Blob([new Uint8Array(await response.arrayBuffer())]), 'pack.zip')
      const preview = await ok<{ courseQuestions: number }>(
        request(outsider, '/backup/preview', { method: 'POST', body }),
      )
      assert.equal(preview.courseQuestions, 2)
    })

    await t.test('removed from the course, members keep their copies as their own', async () => {
      assert.equal((await send(professor, 'DELETE', `/lectures/course-questions/${shared}`)).status, 204)
      const copy = (await list(student)).find((q) => q.question === 'Why is a bound orbit an ellipse?')
      assert.equal(copy?.courseQuestionId, null)
      assert.equal(copy?.rating, 'missed')
      assert.equal((await send(student, 'DELETE', `/lectures/quiz/questions/${copy?.id}`)).status, 204)
      const [left] = await db
        .select()
        .from(schema.courseQuestions)
        .where(eq(schema.courseQuestions.id, shared))
      assert.equal(left, undefined)
    })
  },
)
