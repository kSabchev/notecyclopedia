import { type LectureQuiz, QUIZ_FILTERS } from '@nc/shared'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse } from '../access'
import { db, schema } from '../db'
import { HttpError, localeInput, me, param } from '../http'
import {
  editCourseQuestion,
  removeCourseQuestion,
  shareQuestion,
  writeCourseQuestion,
} from '../services/study/course-questions'
import {
  deleteQuestion,
  generateLectureQuiz,
  listQuestions,
  practiceQuestions,
  quizStats,
  rateQuestion,
} from '../services/study/lecture-quiz'
import { isLectureTaken, lectureTaken } from './files'

/** Whole lectures: an original (slides or PDF) with the pages and calculators that share its number. */
export const lectures = Router()

const lectureNumber = z.number().int().positive().max(2_147_483_647)

/**
 * Move a lecture to another course (or renumber it within its course). The original moves, and with `withParts`
 * also the pages with that lecture number (lecture, theory, notes, sources, example problems), the files attached
 * to them and the calculators tagged with it, all taking the new number. Search chunks follow their sources.
 */
lectures.post('/move', async (req, res) => {
  const user = me(req)
  const body = z
    .object({
      courseId: z.string().uuid(),
      lectureNumber,
      toCourseId: z.string().uuid(),
      toLectureNumber: lectureNumber,
      withParts: z.boolean().default(true),
    })
    .parse(req.body)
  const { courseId: from, lectureNumber: n, toCourseId: to, toLectureNumber: toN, withParts } = body
  if (from === to && n === toN) throw new HttpError(400, 'The lecture is already there.')
  await assertCourse(from, user.id, 'editor')
  if (to !== from) await assertCourse(to, user.id, 'editor')

  const [original] = await db
    .select({ id: schema.files.id, pageId: schema.files.pageId })
    .from(schema.files)
    .where(and(eq(schema.files.courseId, from), eq(schema.files.lectureNumber, n)))
  if (!original) throw new HttpError(404, `Lecture ${n} has no original in this course.`)

  const result = await db
    .transaction(async (tx) => {
      const pageIds = withParts
        ? (
            await tx
              .select({ id: schema.pages.id })
              .from(schema.pages)
              .where(and(eq(schema.pages.courseId, from), eq(schema.pages.lectureNumber, n)))
              .orderBy(schema.pages.sortOrder)
          ).map((p) => p.id)
        : []
      const attached = pageIds.length
        ? (
            await tx
              .select({ id: schema.files.id })
              .from(schema.files)
              .where(and(eq(schema.files.courseId, from), inArray(schema.files.pageId, pageIds)))
          )
            .map((f) => f.id)
            .filter((id) => id !== original.id)
        : []

      // The original: it keeps its page only if that page moves with it.
      const [file] = await tx
        .update(schema.files)
        .set({
          courseId: to,
          lectureNumber: toN,
          pageId:
            to === from || (original.pageId && pageIds.includes(original.pageId)) ? original.pageId : null,
        })
        .where(eq(schema.files.id, original.id))
        .returning({
          id: schema.files.id,
          courseId: schema.files.courseId,
          lectureNumber: schema.files.lectureNumber,
        })

      if (pageIds.length) {
        const [last] = await tx
          .select({ sortOrder: sql<number>`coalesce(max(${schema.pages.sortOrder}), -1) + 1` })
          .from(schema.pages)
          .where(eq(schema.pages.courseId, to))
        for (const [i, id] of pageIds.entries())
          await tx
            .update(schema.pages)
            .set({
              courseId: to,
              lectureNumber: toN,
              ...(to !== from && { sortOrder: (last?.sortOrder ?? 0) + i }),
              updatedAt: new Date(),
              updatedBy: user.id,
            })
            .where(eq(schema.pages.id, id))
      }
      // Files attached to the moved pages go along; one that was another lecture's original is unmarked there.
      if (attached.length && to !== from)
        await tx
          .update(schema.files)
          .set({ courseId: to, lectureNumber: null })
          .where(inArray(schema.files.id, attached))

      const calcs = withParts
        ? await tx
            .update(schema.calculators)
            .set({ courseId: to, lectureNumber: toN, updatedAt: new Date() })
            .where(
              and(
                eq(schema.calculators.courseId, from),
                eq(schema.calculators.lectureNumber, n),
                // Tags are personal: your calculators move with the lecture.
                eq(schema.calculators.ownerId, user.id),
              ),
            )
            .returning({ id: schema.calculators.id })
        : []
      // As when a page moves: calculators made from a moved page follow it.
      if (pageIds.length && to !== from)
        await tx
          .update(schema.calculators)
          .set({ courseId: to, updatedAt: new Date() })
          .where(
            and(
              eq(schema.calculators.courseId, from),
              inArray(schema.calculators.sourcePageId, pageIds),
              eq(schema.calculators.ownerId, user.id),
            ),
          )

      if (to !== from) {
        const fileIds = [original.id, ...attached]
        await tx
          .update(schema.chunks)
          .set({ courseId: to })
          .where(and(eq(schema.chunks.sourceType, 'file'), inArray(schema.chunks.sourceId, fileIds)))
        if (pageIds.length)
          await tx
            .update(schema.chunks)
            .set({ courseId: to })
            .where(and(eq(schema.chunks.sourceType, 'page'), inArray(schema.chunks.sourceId, pageIds)))
      }
      return { original: file, pages: pageIds.length, calculators: calcs.length }
    })
    .catch(async (e) => {
      throw isLectureTaken(e) ? await lectureTaken(to, toN) : e
    })
  res.json(result)
})

/**
 * "Quiz me on this lecture". Saved questions come first and cost nothing; when none are left to practise (or with
 * `?fresh=1`, "New questions"), Claude writes new ones about the sections asked about least, and they are saved.
 * Any member may ask: the questions are their own.
 */
lectures.post('/quiz', async (req, res) => {
  const user = me(req)
  const {
    courseId,
    lectureNumber: n,
    locale,
  } = z.object({ courseId: z.string().uuid(), lectureNumber, locale: localeInput }).parse(req.body)
  await assertCourse(courseId, user.id)
  if (req.query.fresh !== '1') {
    const saved = await practiceQuestions(user.id, courseId, n)
    if (saved.length) {
      const body: LectureQuiz = { questions: saved, fromBank: true, usage: null }
      return res.json(body)
    }
  }
  res.json(await generateLectureQuiz(user.id, courseId, n, locale))
})

/** Your saved quiz questions per lecture, for the lecture cards. */
lectures.get('/quiz/stats', async (req, res) => {
  res.json(await quizStats(me(req).id))
})

/** "Got it" or "Not yet" for a saved question (null clears it). */
lectures.patch('/quiz/questions/:id', async (req, res) => {
  const { rating } = z.object({ rating: z.enum(['got', 'missed']).nullable() }).parse(req.body)
  const user = me(req)
  const timeZone = (user as { timezone?: string | null }).timezone
  await rateQuestion(z.string().uuid().parse(param(req, 'id')), user.id, rating, new Date(), timeZone)
  res.status(204).end()
})

/** A practice round of saved questions, of one lecture or (without a number) mixed from the whole course. No AI. */
lectures.post('/quiz/practice', async (req, res) => {
  const user = me(req)
  const { courseId, lectureNumber: n } = z
    .object({ courseId: z.string().uuid(), lectureNumber: lectureNumber.nullable().default(null) })
    .parse(req.body)
  await assertCourse(courseId, user.id)
  const body: LectureQuiz = {
    questions: await practiceQuestions(user.id, courseId, n),
    fromBank: true,
    usage: null,
  }
  res.json(body)
})

/** Your saved questions of a course or lecture, filtered by how they went and searched. */
lectures.get('/quiz/questions', async (req, res) => {
  const user = me(req)
  const q = z
    .object({
      courseId: z.string().uuid(),
      lectureNumber: z.coerce.number().pipe(lectureNumber).optional(),
      filter: z.enum(QUIZ_FILTERS).default('all'),
      q: z.string().max(200).optional(),
    })
    .parse(req.query)
  await assertCourse(q.courseId, user.id)
  res.json(
    await listQuestions(user.id, q.courseId, {
      lectureNumber: q.lectureNumber,
      filter: q.filter,
      query: q.q,
    }),
  )
})

/** Share one of your saved questions with the course (editors): every member then practises it. */
lectures.post('/quiz/questions/:id/share', async (req, res) => {
  const id = await shareQuestion(z.string().uuid().parse(param(req, 'id')), me(req).id)
  res.status(201).json({ courseQuestionId: id })
})

const courseQuestionText = z.object({
  question: z.string().trim().min(1).max(1000),
  answer: z.string().trim().min(1).max(3000),
})

/** Write a question about a page for the course (editors). */
lectures.post('/course-questions', async (req, res) => {
  const body = courseQuestionText.extend({ pageId: z.string().uuid() }).parse(req.body)
  res.status(201).json({ courseQuestionId: await writeCourseQuestion(me(req).id, body) })
})

/** Correct a course question (editors); members' copies get the new text and keep their ratings. */
lectures.put('/course-questions/:id', async (req, res) => {
  await editCourseQuestion(
    z.string().uuid().parse(param(req, 'id')),
    me(req).id,
    courseQuestionText.parse(req.body),
  )
  res.status(204).end()
})

/** Remove a question from the course (editors); members keep their copies as their own. */
lectures.delete('/course-questions/:id', async (req, res) => {
  await removeCourseQuestion(z.string().uuid().parse(param(req, 'id')), me(req).id)
  res.status(204).end()
})

/** Delete a saved question (a bad one, or one you no longer need). */
lectures.delete('/quiz/questions/:id', async (req, res) => {
  await deleteQuestion(z.string().uuid().parse(param(req, 'id')), me(req).id)
  res.status(204).end()
})
