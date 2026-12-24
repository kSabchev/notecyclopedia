import { type PastExam, type PastExamInput, type PastExamsOfCourse, examLectures } from '@nc/study'
import { and, asc, desc, eq, inArray, isNotNull, notInArray, sql } from 'drizzle-orm'
import { db, schema } from '../../db'
import { HttpError } from '../../http'

/** Past exams: course content that editors keep; each student links their own calculators to the problems. */

/** A course's past exams with their problems, newest first; the calculators are the user's own. */
export async function listPastExams(courseId: string, userId: string, examId?: string): Promise<PastExam[]> {
  const exams = await db
    .select({
      id: schema.pastExams.id,
      courseId: schema.pastExams.courseId,
      title: schema.pastExams.title,
      takenOn: schema.pastExams.takenOn,
      fileId: schema.pastExams.fileId,
      fileName: schema.files.name,
      createdAt: schema.pastExams.createdAt,
    })
    .from(schema.pastExams)
    .leftJoin(schema.files, eq(schema.files.id, schema.pastExams.fileId))
    .where(and(eq(schema.pastExams.courseId, courseId), examId ? eq(schema.pastExams.id, examId) : undefined))
    .orderBy(desc(schema.pastExams.takenOn), desc(schema.pastExams.createdAt))
  if (!exams.length) return []
  const problems = await db
    .select({
      id: schema.pastExamProblems.id,
      examId: schema.pastExamProblems.examId,
      label: schema.pastExamProblems.label,
      question: schema.pastExamProblems.question,
      answer: schema.pastExamProblems.answer,
      lectureNumber: schema.pastExamProblems.lectureNumber,
      pageId: schema.pages.id,
      pageTitle: schema.pages.title,
      calculatorId: schema.calculators.id,
      calculatorName: schema.calculators.name,
    })
    .from(schema.pastExamProblems)
    // A linked page that moved to another course is no longer shown.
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
    .leftJoin(schema.calculators, eq(schema.calculators.id, schema.pastExamCalculators.calculatorId))
    .where(
      inArray(
        schema.pastExamProblems.examId,
        exams.map((e) => e.id),
      ),
    )
    .orderBy(asc(schema.pastExamProblems.position))
  return exams.map((e) => ({
    ...e,
    createdAt: e.createdAt.toISOString(),
    problems: problems
      .filter((p) => p.examId === e.id)
      .map((p) => ({
        id: p.id,
        label: p.label,
        question: p.question,
        answer: p.answer,
        lectureNumber: p.lectureNumber,
        pageId: p.pageId,
        pageTitle: p.pageTitle,
        calculator:
          p.calculatorId && p.calculatorName ? { id: p.calculatorId, name: p.calculatorName } : null,
      })),
  }))
}

/** The past exams of these courses, by course; a course without any is left out. */
export async function pastExamsByCourse(courseIds: string[]): Promise<PastExamsOfCourse[]> {
  if (!courseIds.length) return []
  const { pastExams, pastExamProblems, pages } = schema
  const exams = await db
    .select({
      id: pastExams.id,
      courseId: pastExams.courseId,
      title: pastExams.title,
      takenOn: pastExams.takenOn,
      fileId: pastExams.fileId,
    })
    .from(pastExams)
    .where(inArray(pastExams.courseId, courseIds))
    .orderBy(sql`${pastExams.takenOn} DESC NULLS LAST`, desc(pastExams.createdAt))
  if (!exams.length) return []
  const used = [...new Set(exams.map((e) => e.courseId))]
  const [problems, titles] = await Promise.all([
    db
      .select({
        examId: pastExamProblems.examId,
        lectureNumber: pastExamProblems.lectureNumber,
        hasText: sql<boolean>`${pastExamProblems.question} <> ''`,
      })
      .from(pastExamProblems)
      .innerJoin(pastExams, eq(pastExams.id, pastExamProblems.examId))
      .where(inArray(pastExams.courseId, used)),
    // The lecture's own page before others with its number.
    db
      .selectDistinctOn([pages.courseId, pages.lectureNumber], {
        courseId: pages.courseId,
        lectureNumber: pages.lectureNumber,
        title: pages.title,
      })
      .from(pages)
      .where(and(inArray(pages.courseId, used), isNotNull(pages.lectureNumber)))
      .orderBy(
        pages.courseId,
        pages.lectureNumber,
        desc(sql`${pages.type} = 'lecture'`),
        asc(pages.sortOrder),
      ),
  ])
  return used.map((courseId) => {
    const own = exams
      .filter((e) => e.courseId === courseId)
      .map((exam) => ({ exam, problems: problems.filter((p) => p.examId === exam.id) }))
    const { lectures, untagged } = examLectures(own)
    return {
      courseId,
      exams: own.map(({ exam: { courseId: _, ...exam }, problems: list }) => ({
        ...exam,
        problems: list.length,
        withText: list.filter((p) => p.hasText).length,
      })),
      lectures: lectures.map((l) => ({
        ...l,
        title:
          titles.find((p) => p.courseId === courseId && p.lectureNumber === l.lectureNumber)?.title ?? null,
      })),
      untagged,
    }
  })
}

/** The exam's upload and linked pages must be of its course. */
async function checkLinks(courseId: string, input: PastExamInput) {
  if (input.fileId) {
    const [file] = await db
      .select({ id: schema.files.id })
      .from(schema.files)
      .where(and(eq(schema.files.id, input.fileId), eq(schema.files.courseId, courseId)))
    if (!file) throw new HttpError(400, 'The upload must be one of this course')
  }
  const pageIds = [...new Set(input.problems.flatMap((p) => (p.pageId ? [p.pageId] : [])))]
  if (pageIds.length) {
    const found = await db
      .select({ id: schema.pages.id })
      .from(schema.pages)
      .where(and(inArray(schema.pages.id, pageIds), eq(schema.pages.courseId, courseId)))
    if (found.length !== pageIds.length) throw new HttpError(400, 'Linked pages must be of this course')
  }
}

export async function createPastExam(courseId: string, userId: string, input: PastExamInput) {
  await checkLinks(courseId, input)
  return db.transaction(async (tx) => {
    const [exam] = await tx
      .insert(schema.pastExams)
      .values({
        courseId,
        title: input.title,
        takenOn: input.takenOn,
        fileId: input.fileId,
        createdBy: userId,
      })
      .returning({ id: schema.pastExams.id })
    if (!exam) throw new Error('Past exam not saved')
    if (input.problems.length)
      await tx.insert(schema.pastExamProblems).values(
        input.problems.map((p, position) => ({
          examId: exam.id,
          position,
          label: p.label,
          question: p.question,
          answer: p.answer,
          lectureNumber: p.lectureNumber,
          pageId: p.pageId,
        })),
      )
    return exam.id
  })
}

/**
 * Saves the exam and its problems as given: a problem with the id of one of this exam's keeps it (and the
 * calculators students linked to it); others are new; problems left out are deleted.
 */
export async function updatePastExam(examId: string, courseId: string, input: PastExamInput) {
  await checkLinks(courseId, input)
  await db.transaction(async (tx) => {
    await tx
      .update(schema.pastExams)
      .set({ title: input.title, takenOn: input.takenOn, fileId: input.fileId, updatedAt: new Date() })
      .where(eq(schema.pastExams.id, examId))
    const existing = new Set(
      (
        await tx
          .select({ id: schema.pastExamProblems.id })
          .from(schema.pastExamProblems)
          .where(eq(schema.pastExamProblems.examId, examId))
      ).map((r) => r.id),
    )
    const kept = input.problems.flatMap((p) => (p.id && existing.has(p.id) ? [p.id] : []))
    await tx
      .delete(schema.pastExamProblems)
      .where(
        and(
          eq(schema.pastExamProblems.examId, examId),
          kept.length ? notInArray(schema.pastExamProblems.id, kept) : undefined,
        ),
      )
    for (const [position, p] of input.problems.entries()) {
      const values = {
        label: p.label,
        // Undefined leaves a kept problem's text as it is.
        question: p.question,
        answer: p.answer,
        lectureNumber: p.lectureNumber,
        pageId: p.pageId,
        position,
      }
      if (p.id && existing.has(p.id))
        await tx.update(schema.pastExamProblems).set(values).where(eq(schema.pastExamProblems.id, p.id))
      else await tx.insert(schema.pastExamProblems).values({ ...values, examId })
    }
  })
}

/** Links one of the user's own calculators to a problem, or unlinks it (null). */
export async function linkCalculator(problemId: string, userId: string, calculatorId: string | null) {
  if (!calculatorId) {
    await db
      .delete(schema.pastExamCalculators)
      .where(
        and(
          eq(schema.pastExamCalculators.problemId, problemId),
          eq(schema.pastExamCalculators.userId, userId),
        ),
      )
    return
  }
  const [calculator] = await db
    .select({ id: schema.calculators.id })
    .from(schema.calculators)
    .where(and(eq(schema.calculators.id, calculatorId), eq(schema.calculators.ownerId, userId)))
  if (!calculator) throw new HttpError(400, 'Link one of your own calculators')
  await db
    .insert(schema.pastExamCalculators)
    .values({ problemId, userId, calculatorId })
    .onConflictDoUpdate({
      target: [schema.pastExamCalculators.problemId, schema.pastExamCalculators.userId],
      set: { calculatorId },
    })
}
