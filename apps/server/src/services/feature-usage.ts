import type { FeatureUsage } from '@nc/shared'
import { gte, lt, sql } from 'drizzle-orm'
import type { NextFunction, Request, Response } from 'express'
import { db, schema } from '../db'
import { env } from '../env'
import { errorFields, log, routeOf } from '../log'

/**
 * Private counts of what is used: one number per feature and day for the whole server, kept in its own database and
 * shown to admins. No user, course, page or text is stored, so a count cannot be traced to a person beyond what a very
 * small group already knows. `FEATURE_USAGE=off` turns it off.
 */

/** Actions counted when they succeed, by route. AI features also appear, with their cost, in the Claude usage log. */
const ACTIONS: Record<string, string> = {
  'POST /api/pages': 'page-created',
  'PUT /api/pages/:id': 'page-saved',
  'POST /api/files': 'upload',
  'POST /api/files/:id/article-draft': 'article-draft',
  'POST /api/calculators': 'calculator-created',
  'GET /api/calculators/:id/export': 'calculator-export',
  'POST /api/study/practice-results': 'practice-problem',
  'POST /api/lectures/quiz': 'lecture-quiz',
  'POST /api/lectures/quiz/practice': 'quiz-practice',
  'POST /api/lectures/course-questions': 'course-question',
  'POST /api/daily': 'daily-question',
  'POST /api/daily/today': 'daily-question',
  'POST /api/study/plans': 'exam-plan',
  'POST /api/mock-exams': 'mock-exam',
  'POST /api/ai/chat': 'ai-chat',
  'POST /api/ai/topic-hub': 'topic-hub',
  'POST /api/ai/pages/:id/review': 'page-review',
  'POST /api/ai/messages/:id/quick-check': 'quick-check',
  'POST /api/overview/:courseId/summaries': 'overview-summary',
  'GET /api/backup/export': 'backup',
  'GET /api/backup/pack/:courseId': 'course-pack',
}
const DAYS_KEPT = 400

const dayOf = (at: Date) => at.toISOString().slice(0, 10)
let lastPruned = ''

/** Adds to today's counts. Counting must never break or slow what is counted: failures are only logged. */
export async function countUsage(counts: Record<string, number>): Promise<void> {
  const rows = Object.entries(counts).filter(([, count]) => count > 0)
  if (!env.featureUsage || !rows.length) return
  const day = dayOf(new Date())
  try {
    await db
      .insert(schema.featureUsage)
      .values(rows.map(([feature, count]) => ({ day, feature, count })))
      .onConflictDoUpdate({
        target: [schema.featureUsage.day, schema.featureUsage.feature],
        set: { count: sql`${schema.featureUsage.count} + excluded.count` },
      })
    if (lastPruned !== day) {
      lastPruned = day
      const oldest = dayOf(new Date(Date.now() - DAYS_KEPT * 86_400_000))
      await db.delete(schema.featureUsage).where(lt(schema.featureUsage.day, oldest))
    }
  } catch (error) {
    log.warn('usage not counted', errorFields(error))
  }
}

/** Counts the actions in `ACTIONS`, and everything a program signed in with a token does as `connector`. */
export function countActions(req: Request, res: Response, next: NextFunction) {
  res.on('finish', () => {
    if (res.statusCode >= 400) return
    const action = req.tokenId ? 'connector' : ACTIONS[`${req.method} ${routeOf(req)}`]
    if (action) void countUsage({ [action]: 1 })
  })
  next()
}

/** Counts of the last `days` days, most used first. */
export async function usageSince(days: number): Promise<FeatureUsage[]> {
  const from = dayOf(new Date(Date.now() - (days - 1) * 86_400_000))
  const total = sql<number>`sum(${schema.featureUsage.count})::int`
  return db
    .select({
      feature: schema.featureUsage.feature,
      count: total,
      days: sql<number>`count(*)::int`,
      lastDay: sql<string>`max(${schema.featureUsage.day})`,
    })
    .from(schema.featureUsage)
    .where(gte(schema.featureUsage.day, from))
    .groupBy(schema.featureUsage.feature)
    .orderBy(sql`${total} desc`, schema.featureUsage.feature)
}
