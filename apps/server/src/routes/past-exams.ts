import { MAX_EXAM_PROBLEMS, MAX_PROBLEM_TEXT, isCalendarDate } from '@nc/study'
import { eq } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse, memberCourseIds } from '../access'
import { db, schema } from '../db'
import { me, notFound, param } from '../http'
import {
  createPastExam,
  linkCalculator,
  listPastExams,
  pastExamsByCourse,
  updatePastExam,
} from '../services/study/past-exams'

/** Past exams of a course and their problems, tagged by lecture (no AI). Editors keep them; members read them. */
export const pastExams = Router()

const input = z.object({
  title: z.string().trim().min(1).max(200),
  takenOn: z.string().refine(isCalendarDate, 'Expected a date (YYYY-MM-DD)').nullable().default(null),
  fileId: z.string().uuid().nullable().default(null),
  problems: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        label: z.string().trim().min(1).max(20),
        question: z.string().trim().max(MAX_PROBLEM_TEXT).optional(),
        answer: z.string().trim().max(MAX_PROBLEM_TEXT).optional(),
        lectureNumber: z.number().int().positive().max(2_147_483_647).nullable(),
        pageId: z.string().uuid().nullable().default(null),
      }),
    )
    .max(MAX_EXAM_PROBLEMS)
    .default([]),
})

async function loadExam(id: string, userId: string, min: 'viewer' | 'editor' = 'viewer') {
  const [exam] = await db.select().from(schema.pastExams).where(eq(schema.pastExams.id, id))
  if (!exam) throw notFound('Past exam not found')
  await assertCourse(exam.courseId, userId, min)
  return exam
}

const one = async (examId: string, courseId: string, userId: string) =>
  (await listPastExams(courseId, userId, examId))[0]

pastExams.get('/', async (req, res) => {
  const { courseId } = z.object({ courseId: z.string().uuid() }).parse(req.query)
  const user = me(req)
  await assertCourse(courseId, user.id)
  res.json(await listPastExams(courseId, user.id))
})

/** All your courses' past exams at a glance, for Exam prep. */
pastExams.get('/overview', async (req, res) => {
  res.json(await pastExamsByCourse(await memberCourseIds(me(req).id)))
})

pastExams.post('/', async (req, res) => {
  const user = me(req)
  const body = input.extend({ courseId: z.string().uuid() }).parse(req.body)
  await assertCourse(body.courseId, user.id, 'editor')
  const id = await createPastExam(body.courseId, user.id, body)
  res.status(201).json(await one(id, body.courseId, user.id))
})

pastExams.get('/:id', async (req, res) => {
  const user = me(req)
  const exam = await loadExam(param(req, 'id'), user.id)
  res.json(await one(exam.id, exam.courseId, user.id))
})

pastExams.put('/:id', async (req, res) => {
  const user = me(req)
  const exam = await loadExam(param(req, 'id'), user.id, 'editor')
  await updatePastExam(exam.id, exam.courseId, input.parse(req.body))
  res.json(await one(exam.id, exam.courseId, user.id))
})

pastExams.delete('/:id', async (req, res) => {
  const exam = await loadExam(param(req, 'id'), me(req).id, 'editor')
  await db.delete(schema.pastExams).where(eq(schema.pastExams.id, exam.id))
  res.status(204).end()
})

/** Your own calculator for a problem: any member may link one, as calculators are personal. */
pastExams.put('/problems/:id/calculator', async (req, res) => {
  const user = me(req)
  const [problem] = await db
    .select({ examId: schema.pastExamProblems.examId })
    .from(schema.pastExamProblems)
    .where(eq(schema.pastExamProblems.id, param(req, 'id')))
  if (!problem) throw notFound('Problem not found')
  await loadExam(problem.examId, user.id)
  const { calculatorId } = z.object({ calculatorId: z.string().uuid().nullable() }).parse(req.body)
  await linkCalculator(param(req, 'id'), user.id, calculatorId)
  res.status(204).end()
})
