import { missedByLecture } from '@nc/shared'
import type { LectureSignals, PlanReviewData } from '@nc/study'
import { mockExamMisses } from './mock-exams'
import { PRACTICE_DAYS, PRACTICE_WRONG } from './practice-results'
import { courseProgress } from './progress'
import { practiceByLecture } from './study-picks'

/** How far back a mock exam still says what to work on. */
export const MOCK_EXAM_DAYS = PRACTICE_DAYS

/**
 * What your practice says about each lecture of a plan's course: questions missed more than once, the latest mock
 * exam, and practice problems that keep going wrong. The browser works out the coverage and the changes from it
 * (`planCoverage`, `planChanges`), so they follow edits at once. No AI. The caller checks course access.
 */
export async function planReview(
  userId: string,
  plan: { courseId: string; scopePageIds: string[] | null },
  now = new Date(),
): Promise<PlanReviewData> {
  const [progress, practice, exam] = await Promise.all([
    courseProgress(userId, plan.courseId, now),
    practiceByLecture(userId, [plan.courseId], now),
    mockExamMisses(userId, plan.courseId, MOCK_EXAM_DAYS, now),
  ])
  const signals = new Map<number, LectureSignals>()
  const add = (n: number | null, change: Partial<LectureSignals>) => {
    if (n === null) return
    const known = signals.get(n) ?? { lectureNumber: n, recurring: 0, mockMissed: 0, practiceWrong: 0 }
    signals.set(n, { ...known, ...change })
  }
  for (const l of progress.lectures) if (l.recurring) add(l.lectureNumber, { recurring: l.recurring })
  for (const m of exam ? missedByLecture(exam) : []) add(m.lectureNumber, { mockMissed: m.questions.length })
  // As in today's suggestions: wrong again and again, and not put right since.
  for (const p of practice)
    if (p.recentWrong >= PRACTICE_WRONG && !p.latestRight)
      add(p.lectureNumber, { practiceWrong: p.recentWrong })
  return {
    scopePageIds: plan.scopePageIds,
    signals: [...signals.values()].sort((a, b) => a.lectureNumber - b.lectureNumber),
  }
}
