import { MOCK_EXAM_ANSWER_MAX, MOCK_EXAM_GRADES, MOCK_EXAM_MINUTES } from '@nc/shared'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse } from '../access'
import { localeInput, me, param } from '../http'
import { MOCK_EXAM_MAX_QUESTIONS } from '../services/study/mock-exam-grading'
import {
  deleteMockExam,
  getMockExam,
  listMockExams,
  mockExamOptions,
  overrideMockGrade,
  saveMockAnswer,
  startMockExam,
  submitMockExam,
} from '../services/study/mock-exams'

/** Timed mock exams: yours only. AI is called once, when an exam is submitted. */
export const mockExams = Router()

const uuid = z.string().uuid()

mockExams.get('/', async (req, res) => {
  const user = me(req)
  const { courseId } = z.object({ courseId: uuid.optional() }).parse(req.query)
  if (courseId) await assertCourse(courseId, user.id)
  res.json(await listMockExams(user.id, courseId))
})

/** What an exam of the course can draw on, and about what grading it costs. No AI. */
mockExams.get('/options', async (req, res) => {
  const user = me(req)
  const courseId = uuid.parse(req.query.courseId)
  await assertCourse(courseId, user.id)
  res.json(await mockExamOptions(user.id, courseId))
})

mockExams.post('/', async (req, res) => {
  const body = z
    .object({
      courseId: uuid,
      lectures: z.array(z.number().int().positive().max(2_147_483_647)).min(1).max(500).nullable(),
      count: z.number().int().min(1).max(MOCK_EXAM_MAX_QUESTIONS),
      minutes: z.number().int().min(MOCK_EXAM_MINUTES.min).max(MOCK_EXAM_MINUTES.max),
    })
    .parse(req.body)
  res.status(201).json(await startMockExam(me(req).id, body))
})

mockExams.get('/:id', async (req, res) => {
  res.json(await getMockExam(uuid.parse(param(req, 'id')), me(req).id))
})

mockExams.put('/:id/answers/:questionId', async (req, res) => {
  const { answer } = z.object({ answer: z.string().max(MOCK_EXAM_ANSWER_MAX) }).parse(req.body)
  await saveMockAnswer(
    uuid.parse(param(req, 'id')),
    me(req).id,
    uuid.parse(param(req, 'questionId')),
    // Postgres text cannot hold a NUL character.
    answer.replaceAll('\u0000', ''),
  )
  res.status(204).end()
})

mockExams.post('/:id/submit', async (req, res) => {
  const { locale } = z.object({ locale: localeInput }).parse(req.body ?? {})
  res.json(await submitMockExam(uuid.parse(param(req, 'id')), me(req).id, locale))
})

mockExams.put('/:id/verdicts/:questionId', async (req, res) => {
  const { grade } = z.object({ grade: z.enum(MOCK_EXAM_GRADES).nullable() }).parse(req.body)
  res.json(
    await overrideMockGrade(
      uuid.parse(param(req, 'id')),
      me(req).id,
      uuid.parse(param(req, 'questionId')),
      grade,
    ),
  )
})

mockExams.delete('/:id', async (req, res) => {
  await deleteMockExam(uuid.parse(param(req, 'id')), me(req).id)
  res.status(204).end()
})
