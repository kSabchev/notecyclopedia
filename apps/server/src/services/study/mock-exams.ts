import { type CalculatorSpec, calculationSteps, newPracticeSeed, practiceProblem } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import { formatValue } from '@nc/format'
import {
  type ExamCandidate,
  type Locale,
  MOCK_EXAM_GRACE_MS,
  type MockExam,
  type MockExamGrade,
  type MockExamOptions,
  type MockExamQuestion,
  type MockExamResult,
  type MockExamSummary,
  drawExam,
  mockExamEnd,
  mockExamScore,
} from '@nc/shared'
import { and, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from 'drizzle-orm'
import { assertCourse, courseRole, memberCourseIds } from '../../access'
import { db, schema } from '../../db'
import { HttpError, notFound } from '../../http'
import { aiConfigured, createMessage, modelFor } from '../claude-client'
import { estimateCost } from '../claude-usage'
import { syncCourseQuestions } from './course-questions'
import { sectionText } from './lecture-quiz'
import { type GradedQuestion, gradeMockExam, pastExamToGrade } from './mock-exam-grading'

/**
 * Timed mock exams (ADR-008): drawn from your saved questions and your calculators without AI, answered against a
 * clock, graded in one request when you submit. Personal; they never change your ratings of saved questions.
 */

/**
 * About what one question takes to grade, in tokens. The eval's short passages took far less ($0.002 a question); real
 * passages run up to 4,000 characters, so this leans high rather than surprise the student.
 */
const TOKENS_PER_QUESTION = { input_tokens: 900, output_tokens: 110 }
/** A grading request that has not come back after this long is taken as lost, and can be sent again. */
const GRADING_TIMEOUT_MS = 5 * 60_000

type Row = typeof schema.mockExams.$inferSelect

interface Candidate extends ExamCandidate {
  make: () => MockExamQuestion
}

const withUnit = (value: string, unit?: string) => (unit ? `${value} ${unit}` : value)

/** A calculation with new numbers from a calculator; null when its ranges give no valid problem. */
function calculation(
  calculator: { id: string; spec: CalculatorSpec },
  lectureNumber: number | null,
  like: string | null,
): MockExamQuestion | null {
  const { spec } = calculator
  const problem = practiceProblem(spec, newPracticeSeed())
  if (!problem) return null
  const precision = (key: string) => spec.outputs.find((o) => o.key === key)?.precision ?? 3
  return {
    id: crypto.randomUUID(),
    pageId: null,
    pageTitle: null,
    nodeId: null,
    section: null,
    lectureNumber,
    question: '',
    calculation: {
      calculatorId: calculator.id,
      name: spec.name,
      given: spec.inputs.map((i) => ({
        label: i.label,
        value: problem.inputs[i.key] as number,
        ...(i.unit && { unit: i.unit }),
      })),
      find: spec.outputs.map((o) => ({ label: o.label, ...(o.unit && { unit: o.unit }) })),
      like,
    },
    // The working, from the engine: what the answer is graded against, and what the review shows.
    expected: calculationSteps(spec, problem.inputs)
      .map((s) =>
        [
          `${s.label}: ${s.formula}`,
          s.value === null ? '' : ` = ${withUnit(formatValue(s.value, precision(s.key)), s.unit)}`,
          s.explanation ? ` (${s.explanation})` : '',
        ].join(''),
      )
      .join('\n'),
    computed: spec.outputs.map(
      (o) =>
        `${o.label} = ${withUnit(formatValue(problem.values[o.key] as number, o.precision ?? 3), o.unit)}`,
    ),
  }
}

/**
 * Everything an exam of the course can draw on: your saved questions (course and daily questions too) on pages shared
 * with AI, since grading sends their text; your calculators of the course; and past exam problems you linked a
 * calculator to, as a problem like them. A past exam problem whose text is saved is asked as it was; the others only
 * weigh the lectures.
 */
async function examPool(userId: string, courseId: string) {
  await syncCourseQuestions(userId, [courseId])
  const [questions, calculators, problems] = await Promise.all([
    db
      .select({
        pageId: schema.quizQuestions.pageId,
        pageTitle: schema.pages.title,
        lectureNumber: schema.pages.lectureNumber,
        nodeId: schema.quizQuestions.nodeId,
        section: schema.quizQuestions.section,
        question: schema.quizQuestions.question,
        answer: schema.quizQuestions.answer,
      })
      .from(schema.quizQuestions)
      .innerJoin(schema.pages, eq(schema.pages.id, schema.quizQuestions.pageId))
      .where(
        and(
          eq(schema.quizQuestions.userId, userId),
          eq(schema.pages.courseId, courseId),
          eq(schema.pages.aiVisible, true),
        ),
      ),
    db
      .select({
        id: schema.calculators.id,
        spec: schema.calculators.spec,
        courseId: schema.calculators.courseId,
        lectureNumber: schema.calculators.lectureNumber,
      })
      .from(schema.calculators)
      .where(and(eq(schema.calculators.ownerId, userId), isNull(schema.calculators.archivedAt))),
    db
      .select({
        label: schema.pastExamProblems.label,
        question: schema.pastExamProblems.question,
        answer: schema.pastExamProblems.answer,
        lectureNumber: schema.pastExamProblems.lectureNumber,
        pageId: schema.pages.id,
        pageTitle: schema.pages.title,
        exam: schema.pastExams.title,
        calculatorId: schema.pastExamCalculators.calculatorId,
      })
      .from(schema.pastExamProblems)
      .innerJoin(schema.pastExams, eq(schema.pastExams.id, schema.pastExamProblems.examId))
      .leftJoin(
        schema.pages,
        and(eq(schema.pages.id, schema.pastExamProblems.pageId), eq(schema.pages.courseId, courseId)),
      )
      .leftJoin(
        schema.pastExamCalculators,
        and(
          eq(schema.pastExamCalculators.problemId, schema.pastExamProblems.id),
          eq(schema.pastExamCalculators.userId, userId),
        ),
      )
      .where(eq(schema.pastExams.courseId, courseId)),
  ])
  const pastExamProblems = new Map<number, number>()
  for (const p of problems)
    if (p.lectureNumber !== null)
      pastExamProblems.set(p.lectureNumber, (pastExamProblems.get(p.lectureNumber) ?? 0) + 1)

  const pool: Candidate[] = questions.map((q) => ({
    kind: 'question',
    lectureNumber: q.lectureNumber,
    make: () => ({
      id: crypto.randomUUID(),
      pageId: q.pageId,
      pageTitle: q.pageTitle,
      nodeId: q.nodeId,
      section: q.section,
      lectureNumber: q.lectureNumber,
      question: q.question,
      calculation: null,
      expected: q.answer,
      computed: null,
    }),
  }))
  for (const p of problems) {
    if (!p.question) continue
    pool.push({
      kind: 'pastExam',
      lectureNumber: p.lectureNumber,
      make: () => ({
        id: crypto.randomUUID(),
        pageId: p.pageId,
        pageTitle: p.pageTitle,
        nodeId: null,
        section: null,
        lectureNumber: p.lectureNumber,
        question: p.question,
        pastExam: `${p.exam}, ${p.label}`,
        calculation: null,
        expected: p.answer || null,
        computed: null,
      }),
    })
  }
  // One problem per calculator, named after a past exam problem when you linked it to one.
  for (const calculator of calculators) {
    const like = problems.find((p) => p.calculatorId === calculator.id)
    if (!like && calculator.courseId !== courseId) continue
    const lectureNumber =
      like?.lectureNumber ?? (calculator.courseId === courseId ? calculator.lectureNumber : null)
    const made = calculation(calculator, lectureNumber, like ? `${like.exam}, ${like.label}` : null)
    if (made) pool.push({ kind: 'calculator', lectureNumber, make: () => made })
  }
  return { pool, pastExamProblems }
}

/** What a mock exam of the course can draw on, by lecture, and about what grading costs. */
export async function mockExamOptions(userId: string, courseId: string): Promise<MockExamOptions> {
  const { pool, pastExamProblems } = await examPool(userId, courseId)
  const lectures = new Map<number | null, MockExamOptions['lectures'][number]>()
  for (const c of pool) {
    const row = lectures.get(c.lectureNumber) ?? {
      lectureNumber: c.lectureNumber,
      questions: 0,
      calculators: 0,
      pastExamQuestions: 0,
      pastExamProblems: c.lectureNumber === null ? 0 : (pastExamProblems.get(c.lectureNumber) ?? 0),
    }
    if (c.kind === 'question') row.questions++
    else if (c.kind === 'pastExam') row.pastExamQuestions++
    else row.calculators++
    lectures.set(c.lectureNumber, row)
  }
  const cost = estimateCost(modelFor('mock-exam-grading'), TOKENS_PER_QUESTION)
  return {
    lectures: [...lectures.values()].sort(
      (a, b) => (a.lectureNumber ?? Number.MAX_SAFE_INTEGER) - (b.lectureNumber ?? Number.MAX_SAFE_INTEGER),
    ),
    costPerQuestion: cost === null ? null : Number(cost),
    aiConfigured: aiConfigured(),
  }
}

/** The exam as its student sees it: the answers to compare with only once it is submitted. */
function toExam(row: Row): MockExam {
  return {
    id: row.id,
    courseId: row.courseId,
    lectures: row.lectures,
    minutes: row.minutes,
    startedAt: row.startedAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    gradedAt: row.gradedAt?.toISOString() ?? null,
    remainingMs: Math.max(
      0,
      mockExamEnd({ startedAt: row.startedAt.toISOString(), minutes: row.minutes }) - Date.now(),
    ),
    questions: row.submittedAt
      ? row.questions
      : row.questions.map((q) => ({ ...q, expected: null, computed: null })),
    answers: row.answers,
    results: row.results,
    usage: row.usage ?? null,
  }
}

const e = schema.mockExams

/** Your own exam, in a course you are still a member of. */
async function loadExam(id: string, userId: string): Promise<Row> {
  const [row] = await db
    .select()
    .from(e)
    .where(and(eq(e.id, id), eq(e.userId, userId)))
  if (!row || !(await courseRole(row.courseId, userId))) throw notFound('Mock exam not found')
  return row
}

export const getMockExam = async (id: string, userId: string) => toExam(await loadExam(id, userId))

/** Your exams, newest first, of one course or of all your courses. */
export async function listMockExams(userId: string, courseId?: string): Promise<MockExamSummary[]> {
  const courseIds = courseId ? [courseId] : await memberCourseIds(userId)
  if (!courseIds.length) return []
  const rows = await db
    .select()
    .from(e)
    .where(and(eq(e.userId, userId), inArray(e.courseId, courseIds)))
    .orderBy(desc(e.startedAt))
  return rows.map((row) => ({
    id: row.id,
    courseId: row.courseId,
    lectures: row.lectures,
    minutes: row.minutes,
    startedAt: row.startedAt.toISOString(),
    submittedAt: row.submittedAt?.toISOString() ?? null,
    graded: row.gradedAt !== null,
    score: mockExamScore(row.questions, row.results),
  }))
}

export async function startMockExam(
  userId: string,
  o: { courseId: string; lectures: number[] | null; count: number; minutes: number },
  random: () => number = Math.random,
  now = new Date(),
): Promise<MockExam> {
  await assertCourse(o.courseId, userId)
  const { pool, pastExamProblems } = await examPool(userId, o.courseId)
  const inScope = o.lectures
    ? pool.filter((c) => c.lectureNumber !== null && o.lectures?.includes(c.lectureNumber))
    : pool
  const questions = drawExam(inScope, o.count, pastExamProblems, random).map((c) => c.make())
  if (!questions.length)
    throw new HttpError(
      400,
      'There are no saved questions, past exam questions or calculators to make an exam from in the chosen lectures.',
    )
  const [row] = await db
    .insert(e)
    .values({
      userId,
      courseId: o.courseId,
      lectures: o.lectures,
      minutes: o.minutes,
      questions,
      startedAt: now,
    })
    .returning()
  if (!row) throw new Error('mock exam insert failed')
  return toExam(row)
}

/** Keeps one answer while the exam runs; saving each on its own means a closed tab loses nothing. */
export async function saveMockAnswer(
  id: string,
  userId: string,
  questionId: string,
  answer: string,
  now = new Date(),
) {
  const row = await loadExam(id, userId)
  if (!row.questions.some((q) => q.id === questionId)) throw notFound('Question not found')
  const end = mockExamEnd({ startedAt: row.startedAt.toISOString(), minutes: row.minutes })
  if (now.getTime() > end + MOCK_EXAM_GRACE_MS) throw new HttpError(409, 'The time for this exam is up.')
  const [saved] = await db
    .update(e)
    .set({ answers: sql`${e.answers} || jsonb_build_object(${questionId}::text, ${answer}::text)` })
    .where(and(eq(e.id, id), isNull(e.submittedAt)))
    .returning({ id: e.id })
  if (!saved) throw new HttpError(409, 'This exam is already submitted.')
}

/** The questions to send: those answered whose page can still be read by AI; and results for the rest. */
async function prepareGrading(row: Row) {
  const pageIds = [...new Set(row.questions.flatMap((q) => (q.pageId ? [q.pageId] : [])))]
  // Visibility is checked now, not when the exam was drawn (ADR-003).
  const pages = pageIds.length
    ? await db
        .select({ id: schema.pages.id, content: schema.pages.content })
        .from(schema.pages)
        .where(
          and(
            inArray(schema.pages.id, pageIds),
            eq(schema.pages.courseId, row.courseId),
            eq(schema.pages.aiVisible, true),
          ),
        )
    : []
  const contents = new Map(pages.map((p) => [p.id, p.content as DocJSON]))
  const results: Record<string, MockExamResult> = {}
  const send: { id: string; graded: GradedQuestion }[] = []
  for (const q of row.questions) {
    const answer = row.answers[q.id]?.trim() ?? ''
    if (!answer) {
      // Nothing to read: no need to pay for it.
      results[q.id] = { grade: 'incorrect', feedback: null }
      continue
    }
    if (q.calculation) {
      const given = q.calculation.given.map((g) => `${g.label} = ${withUnit(String(g.value), g.unit)}`)
      const find = q.calculation.find.map((f) => (f.unit ? `${f.label} (${f.unit})` : f.label))
      send.push({
        id: q.id,
        graded: {
          question: `${q.calculation.name}. Given: ${given.join('; ')}. Find: ${find.join('; ')}.`,
          expectedAnswer: q.expected,
          source: q.expected ?? '',
          computed: q.computed ?? undefined,
          answer,
        },
      })
      continue
    }
    const content = q.pageId ? contents.get(q.pageId) : undefined
    if (q.pastExam) {
      const graded = pastExamToGrade({
        question: q.question,
        expected: q.expected,
        example: content ? sectionText(content, null) : null,
        answer,
      })
      if (graded) send.push({ id: q.id, graded })
      else results[q.id] = { grade: null, feedback: null, ungraded: 'answer' }
      continue
    }
    if (!content) {
      results[q.id] = { grade: null, feedback: null, ungraded: 'source' }
      continue
    }
    send.push({
      id: q.id,
      graded: {
        question: q.question,
        expectedAnswer: q.expected,
        // The section, or the whole page when its heading is gone.
        source: sectionText(content, q.nodeId) || sectionText(content, null),
        answer,
      },
    })
  }
  return { results, send }
}

/**
 * Submits the exam (its answers are final from here) and grades it in one request. When grading fails the answers
 * stay, and submitting again tries again. A second submit while one runs is refused, so it is paid for once.
 */
export async function submitMockExam(
  id: string,
  userId: string,
  locale: Locale = 'en',
  create: typeof createMessage = createMessage,
  now = new Date(),
): Promise<MockExam> {
  const loaded = await loadExam(id, userId)
  if (loaded.gradedAt) return toExam(loaded)
  await db
    .update(e)
    .set({ submittedAt: now })
    .where(and(eq(e.id, id), isNull(e.submittedAt)))
  const [row] = await db
    .update(e)
    .set({ gradingAt: now })
    .where(
      and(
        eq(e.id, id),
        isNull(e.gradedAt),
        or(isNull(e.gradingAt), lt(e.gradingAt, new Date(now.getTime() - GRADING_TIMEOUT_MS))),
      ),
    )
    .returning()
  if (!row) throw new HttpError(409, 'This exam is being graded. Reload in a moment.')
  try {
    const { results, send } = await prepareGrading(row)
    let usage = null
    if (send.length) {
      const graded = await gradeMockExam({ questions: send.map((s) => s.graded), locale, userId, create })
      send.forEach((s, i) => {
        results[s.id] = graded.grades[i] as MockExamResult
      })
      usage = graded.usage
    }
    return await changeResults(
      id,
      (kept) =>
        Object.fromEntries(
          Object.entries(results).map(([key, result]) => [
            key,
            // A verdict you gave while grading failed or ran still counts.
            kept[key]?.override ? { ...result, override: kept[key]?.override } : result,
          ]),
        ),
      { usage, gradedAt: new Date(), gradingAt: null },
    )
  } catch (error) {
    await db.update(e).set({ gradingAt: null }).where(eq(e.id, id))
    throw error
  }
}

type Results = Record<string, MockExamResult>

/** Reads and rewrites the results with the row locked, so a verdict and the grading never overwrite each other. */
async function changeResults(
  id: string,
  change: (kept: Results) => Results,
  also: Partial<typeof schema.mockExams.$inferInsert> = {},
): Promise<MockExam> {
  return db.transaction(async (tx) => {
    const [locked] = await tx.select({ results: e.results }).from(e).where(eq(e.id, id)).for('update')
    if (!locked) throw notFound('Mock exam not found')
    const [row] = await tx
      .update(e)
      .set({ results: change(locked.results), ...also })
      .where(eq(e.id, id))
      .returning()
    return toExam(row as Row)
  })
}

/** Your own verdict on an answer, which counts instead of the AI's; null goes back to the AI's. */
export async function overrideMockGrade(
  id: string,
  userId: string,
  questionId: string,
  grade: MockExamGrade | null,
): Promise<MockExam> {
  const row = await loadExam(id, userId)
  if (!row.submittedAt) throw new HttpError(409, 'Submit the exam before marking answers.')
  if (!row.questions.some((q) => q.id === questionId)) throw notFound('Question not found')
  return changeResults(id, (kept) => ({
    ...kept,
    [questionId]: { ...(kept[questionId] ?? { grade: null, feedback: null }), override: grade },
  }))
}

export async function deleteMockExam(id: string, userId: string) {
  const row = await loadExam(id, userId)
  await db.delete(e).where(eq(e.id, row.id))
}

/** Questions missed in the latest submitted exam of the last `days` days, by lecture. */
export async function mockExamMisses(userId: string, courseId: string, days: number, now = new Date()) {
  const [row] = await db
    .select({ questions: e.questions, results: e.results, submittedAt: e.submittedAt })
    .from(e)
    .where(and(eq(e.userId, userId), eq(e.courseId, courseId), isNotNull(e.submittedAt)))
    .orderBy(desc(e.submittedAt))
    .limit(1)
  if (!row?.submittedAt || now.getTime() - row.submittedAt.getTime() > days * 86_400_000) return null
  return row
}
