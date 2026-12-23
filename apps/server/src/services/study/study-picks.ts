import type { StudyPick, StudyPickKind } from '@nc/shared'
import { and, asc, eq, gte, inArray, isNotNull, sql } from 'drizzle-orm'
import { memberCourseIds } from '../../access'
import { db, schema } from '../../db'
import { syncCourseQuestions } from './course-questions'
import { restEnded } from './lecture-quiz'

/**
 * Today's suggestions on Home and Practise: lectures to work on, each with its reason, from the student's own
 * ratings, attempts and exam plans (ADR-007). No AI, nothing scheduled: worked out when asked, the same for the
 * same data.
 */

/** How many suggestions are shown. */
export const STUDY_PICKS = 5
/** How many "Not yet" attempts make a mistake recurring. */
export const RECURRING_MISSES = 2

/**
 * SQL, in a query over `quiz_questions` joined to `pages`: the question has {@link RECURRING_MISSES} or more "Not yet"
 * attempts in its page's course. Attempts count in the course they were made in.
 */
export function missedRepeatedly() {
  const q = schema.quizQuestions
  const a = schema.quizAttempts
  return sql`(SELECT count(*) FROM ${a} WHERE ${a.questionId} = ${q.id} AND ${a.rating} = 'missed' AND ${a.courseId} = ${schema.pages.courseId}) >= ${RECURRING_MISSES}`
}

const RANK: Record<StudyPickKind, number> = {
  recurring: 0,
  missed: 1,
  due: 2,
  unrated: 3,
  unpractised: 4,
  start: 5,
}

export async function studyPicks(userId: string, today: string, now = new Date()): Promise<StudyPick[]> {
  const courseIds = await memberCourseIds(userId)
  if (!courseIds.length) return []
  await syncCourseQuestions(userId, courseIds)
  const q = schema.quizQuestions
  const p = schema.pages
  const missedOften = missedRepeatedly()
  const [counts, pages, courses, plans] = await Promise.all([
    db
      .select({
        courseId: p.courseId,
        lectureNumber: p.lectureNumber,
        recurring: sql<number>`(count(*) FILTER (WHERE ${q.rating} = 'missed' AND ${missedOften}))::int`,
        missed: sql<number>`(count(*) FILTER (WHERE ${q.rating} = 'missed'))::int`,
        due: sql<number>`(count(*) FILTER (WHERE ${q.rating} = 'got' AND ${restEnded(now)}))::int`,
        unrated: sql<number>`(count(*) FILTER (WHERE ${q.rating} IS NULL))::int`,
        rated: sql<number>`(count(*) FILTER (WHERE ${q.rating} IS NOT NULL))::int`,
      })
      .from(q)
      .innerJoin(p, eq(p.id, q.pageId))
      .where(and(eq(q.userId, userId), inArray(p.courseId, courseIds)))
      .groupBy(p.courseId, p.lectureNumber),
    db
      .select({ id: p.id, courseId: p.courseId, lectureNumber: p.lectureNumber })
      .from(p)
      .where(and(inArray(p.courseId, courseIds), isNotNull(p.lectureNumber)))
      .orderBy(asc(p.lectureNumber), asc(p.sortOrder), asc(p.title), asc(p.id)),
    db
      .select({ id: schema.courses.id, name: schema.courses.name })
      .from(schema.courses)
      .where(inArray(schema.courses.id, courseIds)),
    db
      .select({ courseId: schema.examPlans.courseId, examDate: schema.examPlans.examDate })
      .from(schema.examPlans)
      .where(
        and(
          eq(schema.examPlans.userId, userId),
          eq(schema.examPlans.active, true),
          gte(schema.examPlans.examDate, today),
          inArray(schema.examPlans.courseId, courseIds),
        ),
      ),
  ])

  const key = (courseId: string, n: number | null) => `${courseId}#${n ?? ''}`
  const firstPage = new Map<string, string>()
  for (const page of pages) {
    const k = key(page.courseId, page.lectureNumber)
    if (!firstPage.has(k)) firstPage.set(k, page.id)
  }
  const names = new Map(courses.map((c) => [c.id, c.name]))
  const exams = new Map<string, string>()
  for (const plan of plans) {
    const known = exams.get(plan.courseId)
    if (!known || plan.examDate < known) exams.set(plan.courseId, plan.examDate)
  }
  const pick = (
    kind: StudyPickKind,
    courseId: string,
    lectureNumber: number | null,
    count = 0,
  ): StudyPick => ({
    kind,
    courseId,
    courseName: names.get(courseId) ?? '',
    lectureNumber,
    pageId: lectureNumber === null ? null : (firstPage.get(key(courseId, lectureNumber)) ?? null),
    count,
    examDate: exams.get(courseId) ?? null,
  })

  // One suggestion per lecture: its most pressing reason.
  const picks: StudyPick[] = []
  const withQuestions = new Set<string>()
  for (const c of counts) {
    withQuestions.add(key(c.courseId, c.lectureNumber))
    const reason = (['recurring', 'missed', 'due', 'unrated'] as const).find((kind) => c[kind] > 0)
    if (reason) picks.push(pick(reason, c.courseId, c.lectureNumber, c[reason]))
  }
  // Lectures of a course with an exam ahead that have no saved questions yet.
  for (const k of firstPage.keys()) {
    const [courseId, n] = k.split('#') as [string, string]
    if (exams.has(courseId) && !withQuestions.has(k)) picks.push(pick('unpractised', courseId, Number(n)))
  }
  const nothingRated = counts.every((c) => c.rated === 0)
  if (!picks.length && nothingRated) {
    // Nothing rated yet: the first lecture of the course whose exam is nearest (or of the first course by name).
    const first = [...firstPage.keys()]
      .map((k) => k.split('#') as [string, string])
      .map(([courseId, n]) => pick('start', courseId, Number(n)))
      .sort(byPriority)[0]
    if (first) picks.push(first)
  }
  return picks.sort(byPriority).slice(0, STUDY_PICKS)
}

/** Most pressing reason first, then the nearest exam, then course name and lecture order. */
function byPriority(x: StudyPick, y: StudyPick) {
  return (
    RANK[x.kind] - RANK[y.kind] ||
    (x.examDate ?? '9999').localeCompare(y.examDate ?? '9999') ||
    x.courseName.localeCompare(y.courseName) ||
    x.courseId.localeCompare(y.courseId) ||
    (x.lectureNumber ?? Number.MAX_SAFE_INTEGER) - (y.lectureNumber ?? Number.MAX_SAFE_INTEGER)
  )
}
