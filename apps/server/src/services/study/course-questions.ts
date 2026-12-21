import { and, eq, sql } from 'drizzle-orm'
import { assertCourse, loadPage } from '../../access'
import { db, schema } from '../../db'
import { HttpError, notFound } from '../../http'
import { sectionHash, sectionText } from './lecture-quiz'

/**
 * Questions of a course: its editors keep them (shared from their own bank, or written), and every member practises
 * them at no AI cost. Each member practises a copy in their own bank (`quiz_questions.course_question_id`), so
 * ratings, rests and counts stay personal and work as for their own questions.
 */

/** Gives the user their copy of every question of these courses they do not have yet. */
export async function syncCourseQuestions(userId: string, courseIds: string[]) {
  if (!courseIds.length) return
  await db.execute(sql`
    INSERT INTO quiz_questions (user_id, page_id, node_id, section, section_hash, question, answer, course_question_id)
    SELECT ${userId}, cq.page_id, cq.node_id, cq.section, cq.section_hash, cq.question, cq.answer, cq.id
      FROM course_questions cq
      JOIN pages p ON p.id = cq.page_id
     WHERE p.course_id IN (${sql.join(
       courseIds.map((id) => sql`${id}::uuid`),
       sql`, `,
     )})
    ON CONFLICT (user_id, course_question_id) DO NOTHING`)
}

async function loadCourseQuestion(id: string, userId: string) {
  const [row] = await db
    .select({ id: schema.courseQuestions.id, courseId: schema.pages.courseId })
    .from(schema.courseQuestions)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.courseQuestions.pageId))
    .where(eq(schema.courseQuestions.id, id))
  if (!row) throw notFound('Question not found')
  await assertCourse(row.courseId, userId, 'editor')
  return row
}

/**
 * Shares one of the editor's own saved questions with the course. Their own copy becomes their copy of the course
 * question, so they do not get it twice.
 */
export async function shareQuestion(questionId: string, userId: string) {
  const [own] = await db
    .select({
      id: schema.quizQuestions.id,
      pageId: schema.quizQuestions.pageId,
      nodeId: schema.quizQuestions.nodeId,
      section: schema.quizQuestions.section,
      sectionHash: schema.quizQuestions.sectionHash,
      question: schema.quizQuestions.question,
      answer: schema.quizQuestions.answer,
      courseQuestionId: schema.quizQuestions.courseQuestionId,
      courseId: schema.pages.courseId,
    })
    .from(schema.quizQuestions)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.quizQuestions.pageId))
    .where(and(eq(schema.quizQuestions.id, questionId), eq(schema.quizQuestions.userId, userId)))
  if (!own) throw notFound('Question not found')
  await assertCourse(own.courseId, userId, 'editor')
  if (own.courseQuestionId) throw new HttpError(409, 'This question is already one of the course’s.')
  return db.transaction(async (tx) => {
    const [made] = await tx
      .insert(schema.courseQuestions)
      .values({
        pageId: own.pageId,
        nodeId: own.nodeId,
        section: own.section,
        sectionHash: own.sectionHash,
        question: own.question,
        answer: own.answer,
        createdBy: userId,
      })
      .returning({ id: schema.courseQuestions.id })
    if (!made) throw new Error('Course question not saved')
    await tx
      .update(schema.quizQuestions)
      .set({ courseQuestionId: made.id })
      .where(eq(schema.quizQuestions.id, own.id))
    return made.id
  })
}

/** An editor writes a question about a page (as a whole) for the course. */
export async function writeCourseQuestion(
  userId: string,
  body: { pageId: string; question: string; answer: string },
) {
  const page = await loadPage(body.pageId, userId, 'editor')
  const [made] = await db
    .insert(schema.courseQuestions)
    .values({
      pageId: page.id,
      nodeId: null,
      section: page.title,
      sectionHash: sectionHash(sectionText(page.content, null)),
      question: body.question,
      answer: body.answer,
      createdBy: userId,
    })
    .returning({ id: schema.courseQuestions.id })
  if (!made) throw new Error('Course question not saved')
  return made.id
}

/** An editor corrects a course question; every member's copy gets the new text, their ratings unchanged. */
export async function editCourseQuestion(
  id: string,
  userId: string,
  body: { question: string; answer: string },
) {
  await loadCourseQuestion(id, userId)
  await db.transaction(async (tx) => {
    await tx
      .update(schema.courseQuestions)
      .set({ ...body, updatedAt: new Date() })
      .where(eq(schema.courseQuestions.id, id))
    await tx.update(schema.quizQuestions).set(body).where(eq(schema.quizQuestions.courseQuestionId, id))
  })
}

/** An editor removes a question from the course; members keep their copies as their own questions. */
export async function removeCourseQuestion(id: string, userId: string) {
  await loadCourseQuestion(id, userId)
  await db.delete(schema.courseQuestions).where(eq(schema.courseQuestions.id, id))
}
