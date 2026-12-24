import type { CourseProgress, LectureProgress } from '@nc/shared'
import { and, asc, desc, eq, gte, isNotNull, sql } from 'drizzle-orm'
import { db, schema } from '../../db'
import { syncCourseQuestions } from './course-questions'
import { listMockExams } from './mock-exams'
import { PRACTICE_DAYS } from './practice-results'
import { RECURRING_MISSES, missedRepeatedly } from './study-picks'

/**
 * Your progress in one course, from your saved questions, their attempts and practice problem results (ADR-007): how each lecture stands, which
 * questions you keep missing, and which lectures you have not practised. Personal, and per course: attempts made in
 * another course do not count here. The caller checks course access.
 */

/** Days in each window the trend compares. */
export const TREND_DAYS = 14
/** Attempts each window needs before a trend is shown. */
export const TREND_MIN_ATTEMPTS = 3
/** How far the share of "Got it" must move, in points, to count as up or down. */
export const TREND_POINTS = 15
/** How many mock exams are listed. */
export const MOCK_EXAM_LIST = 5
/** How many recurring mistakes are listed. */
export const RECURRING_LIST = 20

export async function courseProgress(
  userId: string,
  courseId: string,
  now = new Date(),
): Promise<CourseProgress> {
  await syncCourseQuestions(userId, [courseId])
  const q = schema.quizQuestions
  const p = schema.pages
  const a = schema.quizAttempts
  const mine = and(eq(q.userId, userId), eq(p.courseId, courseId))
  const day = 86_400_000
  const recentFrom = new Date(now.getTime() - TREND_DAYS * day)
  const earlierFrom = new Date(now.getTime() - 2 * TREND_DAYS * day)
  const recurring = sql`${q.rating} = 'missed' AND ${missedRepeatedly()}`
  const misses = sql<number>`(SELECT count(*) FROM ${a} WHERE ${a.questionId} = ${q.id} AND ${a.rating} = 'missed' AND ${a.courseId} = ${p.courseId})::int`

  const r = schema.practiceResults
  const practiceFrom = new Date(now.getTime() - PRACTICE_DAYS * day)
  const [counts, windows, mistakes, lectures, practice, exams] = await Promise.all([
    db
      .select({
        lectureNumber: p.lectureNumber,
        notYet: sql<number>`(count(*) FILTER (WHERE ${q.rating} = 'missed'))::int`,
        gotIt: sql<number>`(count(*) FILTER (WHERE ${q.rating} = 'got'))::int`,
        notRated: sql<number>`(count(*) FILTER (WHERE ${q.rating} IS NULL))::int`,
        recurring: sql<number>`(count(*) FILTER (WHERE ${recurring}))::int`,
      })
      .from(q)
      .innerJoin(p, eq(p.id, q.pageId))
      .where(mine)
      .groupBy(p.lectureNumber),
    db
      .select({
        lectureNumber: p.lectureNumber,
        recentGot: sql<number>`(count(*) FILTER (WHERE ${a.createdAt} >= ${recentFrom.toISOString()}::timestamp AND ${a.rating} = 'got'))::int`,
        recentAll: sql<number>`(count(*) FILTER (WHERE ${a.createdAt} >= ${recentFrom.toISOString()}::timestamp))::int`,
        earlierGot: sql<number>`(count(*) FILTER (WHERE ${a.createdAt} < ${recentFrom.toISOString()}::timestamp AND ${a.rating} = 'got'))::int`,
        earlierAll: sql<number>`(count(*) FILTER (WHERE ${a.createdAt} < ${recentFrom.toISOString()}::timestamp))::int`,
      })
      .from(a)
      .innerJoin(q, eq(q.id, a.questionId))
      .innerJoin(p, eq(p.id, q.pageId))
      .where(
        and(
          eq(a.userId, userId),
          eq(a.courseId, courseId),
          eq(p.courseId, courseId),
          gte(a.createdAt, earlierFrom),
          sql`${a.createdAt} <= ${now.toISOString()}::timestamp`,
        ),
      )
      .groupBy(p.lectureNumber),
    db
      .select({
        id: q.id,
        question: q.question,
        pageId: q.pageId,
        pageTitle: p.title,
        nodeId: q.nodeId,
        lectureNumber: p.lectureNumber,
        misses,
      })
      .from(q)
      .innerJoin(p, eq(p.id, q.pageId))
      .where(and(mine, recurring))
      .orderBy(desc(misses), sql`${p.lectureNumber} ASC NULLS LAST`, asc(q.createdAt))
      .limit(RECURRING_LIST),
    db
      .selectDistinct({ lectureNumber: p.lectureNumber })
      .from(p)
      .where(and(eq(p.courseId, courseId), isNotNull(p.lectureNumber))),
    db
      .select({
        lectureNumber: r.lectureNumber,
        practiceTried: sql<number>`(count(*) FILTER (WHERE ${r.createdAt} >= ${practiceFrom.toISOString()}::timestamp))::int`,
        practiceRight: sql<number>`(count(*) FILTER (WHERE ${r.correct} AND ${r.createdAt} >= ${practiceFrom.toISOString()}::timestamp))::int`,
      })
      .from(r)
      .where(and(eq(r.userId, userId), eq(r.courseId, courseId)))
      .groupBy(r.lectureNumber),
    listMockExams(userId, courseId),
  ])

  const trendOf = new Map(windows.map((w) => [w.lectureNumber, trend(w)]))
  const practiceOf = new Map(practice.map((x) => [x.lectureNumber, x]))
  // Lectures with only practice problems are listed too, with no question counts.
  const rows = [
    ...counts,
    ...practice
      .filter((x) => !counts.some((c) => c.lectureNumber === x.lectureNumber))
      .map((x) => ({ lectureNumber: x.lectureNumber, notYet: 0, gotIt: 0, notRated: 0, recurring: 0 })),
  ]
  const practised = new Set(rows.map((c) => c.lectureNumber))
  const byLecture = (x: { lectureNumber: number | null }, y: { lectureNumber: number | null }) =>
    (x.lectureNumber ?? Number.MAX_SAFE_INTEGER) - (y.lectureNumber ?? Number.MAX_SAFE_INTEGER)
  return {
    lectures: rows
      .map(
        (c): LectureProgress => ({
          ...c,
          trend: trendOf.get(c.lectureNumber) ?? null,
          practiceTried: practiceOf.get(c.lectureNumber)?.practiceTried ?? 0,
          practiceRight: practiceOf.get(c.lectureNumber)?.practiceRight ?? 0,
        }),
      )
      .sort(byLecture),
    recurring: mistakes.filter((m) => m.misses >= RECURRING_MISSES),
    neverPractised: lectures
      .map((l) => l.lectureNumber as number)
      .filter((n) => !practised.has(n))
      .sort((x, y) => x - y),
    mockExams: exams.filter((exam) => exam.submittedAt).slice(0, MOCK_EXAM_LIST),
  }
}

/** Up, down or steady by the share of "Got it" in each window; null when either has too few attempts. */
export function trend(w: {
  recentGot: number
  recentAll: number
  earlierGot: number
  earlierAll: number
}): LectureProgress['trend'] {
  if (w.recentAll < TREND_MIN_ATTEMPTS || w.earlierAll < TREND_MIN_ATTEMPTS) return null
  const change = (100 * w.recentGot) / w.recentAll - (100 * w.earlierGot) / w.earlierAll
  return change >= TREND_POINTS ? 'up' : change <= -TREND_POINTS ? 'down' : 'steady'
}
