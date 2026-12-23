import type { PracticeResultRecorded } from '@nc/shared'
import { and, eq } from 'drizzle-orm'
import { courseRole } from '../../access'
import { db, schema } from '../../db'
import { HttpError } from '../../http'

/**
 * Checked calculator practice problems (ADR-007 addendum). The browser checks the numbers with the calculator engine
 * and sends right or wrong; here only ownership and membership are checked. A result is kept with the course and
 * lecture the calculator is tagged with now.
 */

/** How far back suggestions and progress look at practice results. */
export const PRACTICE_DAYS = 14
/** Wrong results in that window that make a lecture worth suggesting (when its latest result is wrong too). */
export const PRACTICE_WRONG = 2

export async function recordPracticeResult(
  userId: string,
  calculatorId: string,
  correct: boolean,
  now = new Date(),
): Promise<PracticeResultRecorded> {
  const [calculator] = await db
    .select({ courseId: schema.calculators.courseId, lectureNumber: schema.calculators.lectureNumber })
    .from(schema.calculators)
    .where(and(eq(schema.calculators.id, calculatorId), eq(schema.calculators.ownerId, userId)))
  // Someone else's calculator is not found, as everywhere else.
  if (!calculator) throw new HttpError(404, 'Calculator not found')
  // Untagged, or tagged with a course you have left: nothing to count it in.
  if (!calculator.courseId || !(await courseRole(calculator.courseId, userId))) return { recorded: false }
  await db.insert(schema.practiceResults).values({
    userId,
    courseId: calculator.courseId,
    calculatorId,
    lectureNumber: calculator.lectureNumber,
    correct,
    createdAt: now,
  })
  return { recorded: true }
}
