import {
  type CourseOverviewData,
  type OverviewSummary,
  type SummaryScope,
  pageConcepts,
  summaryKey,
  summarySource,
} from '@nc/shared'
import { and, eq, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse, loadPage } from '../access'
import { db, schema } from '../db'
import { HttpError, fromAiClient, localeInput, me, param } from '../http'
import { fingerprint, generateSummary } from '../services/overview-summary'

/**
 * The course overview: concepts and formulas by lecture, and your key-concept stars (no AI); and AI summaries of the
 * course and its lectures, made on request.
 */
export const overview = Router()

/**
 * The course's pages with their concepts and your stars, and its formulas with your pins. With `aiOnly`, only the
 * pages AI may use (`aiVisible`): for AI summaries, and for AI clients.
 */
async function courseOutline(
  courseId: string,
  userId: string,
  aiOnly = false,
): Promise<Omit<CourseOverviewData, 'summaries'>> {
  const visible = aiOnly ? eq(schema.pages.aiVisible, true) : undefined
  const rows = await db
    .select({
      id: schema.pages.id,
      title: schema.pages.title,
      type: schema.pages.type,
      lectureNumber: schema.pages.lectureNumber,
      content: schema.pages.content,
    })
    .from(schema.pages)
    .where(and(eq(schema.pages.courseId, courseId), visible))
    .orderBy(sql`${schema.pages.lectureNumber} ASC NULLS LAST`, schema.pages.sortOrder, schema.pages.title)
  const stars = await db
    .select({ pageId: schema.conceptStars.pageId, nodeId: schema.conceptStars.nodeId })
    .from(schema.conceptStars)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.conceptStars.pageId))
    .where(and(eq(schema.conceptStars.userId, userId), eq(schema.pages.courseId, courseId)))
  const starred = new Set(stars.map((s) => `${s.pageId}:${s.nodeId}`))
  // Pinned by this user (pins are personal), as in the formula list.
  const isPinned = sql<boolean>`EXISTS (SELECT 1 FROM formula_pins fp WHERE fp.user_id = ${userId}
    AND fp.page_id = ${schema.formulas.pageId} AND fp.node_id = ${schema.formulas.nodeId})`
  const formulas = await db
    .select({
      id: schema.formulas.id,
      pageId: schema.formulas.pageId,
      nodeId: schema.formulas.nodeId,
      pageTitle: schema.pages.title,
      courseId: schema.pages.courseId,
      lectureNumber: schema.pages.lectureNumber,
      pageType: schema.pages.type,
      label: schema.formulas.label,
      latex: schema.formulas.latex,
      description: schema.formulas.description,
      pinned: isPinned,
    })
    .from(schema.formulas)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.formulas.pageId))
    .where(and(eq(schema.pages.courseId, courseId), visible))
    .orderBy(
      sql`${schema.pages.lectureNumber} ASC NULLS LAST`,
      schema.pages.sortOrder,
      schema.pages.title,
      schema.formulas.position,
    )
  return {
    pages: rows.map(({ content, ...page }) => ({
      ...page,
      concepts: pageConcepts(content).map((c) => ({ ...c, starred: starred.has(`${page.id}:${c.nodeId}`) })),
    })),
    formulas,
  }
}

/**
 * The summaries kept for a course, each outdated if the text it was made from has changed. `outline` is the one AI
 * may see (made with `aiOnly`), as the summaries were made from it.
 */
async function courseSummaries(
  courseId: string,
  outline: Omit<CourseOverviewData, 'summaries'>,
): Promise<Record<string, OverviewSummary>> {
  const rows = await db
    .select()
    .from(schema.overviewSummaries)
    .where(eq(schema.overviewSummaries.courseId, courseId))
  const scopes: SummaryScope[] = ['course', ...new Set(outline.pages.map((p) => p.lectureNumber))]
  const summaries: Record<string, OverviewSummary> = {}
  for (const scope of scopes) {
    const row = rows.find((r) => r.key === summaryKey(scope))
    if (!row) continue
    summaries[row.key] = {
      gist: row.gist,
      points: row.points,
      outdated: row.fingerprint !== fingerprint(summarySource(outline.pages, outline.formulas, scope)),
      createdAt: row.createdAt.toISOString(),
      usage: row.usage,
    }
  }
  return summaries
}

overview.get('/:courseId', async (req, res) => {
  const courseId = z.string().uuid().parse(param(req, 'courseId'))
  const user = me(req)
  await assertCourse(courseId, user.id)
  const aiClient = fromAiClient(req)
  const outline = await courseOutline(courseId, user.id, aiClient)
  const forAi = aiClient ? outline : await courseOutline(courseId, user.id, true)
  const body: CourseOverviewData = { ...outline, summaries: await courseSummaries(courseId, forAi) }
  res.json(body)
})

/**
 * Summarise the course or a lecture with AI, from the outline of its notes, and keep it for the course's members. An
 * editor asks for it; while the pages are unchanged, asking again returns the kept one without calling Claude.
 */
overview.post('/:courseId/summaries', async (req, res) => {
  const courseId = z.string().uuid().parse(param(req, 'courseId'))
  const { scope, locale } = z
    .object({
      scope: z.union([z.literal('course'), z.number().int().positive().max(2_147_483_647), z.null()]),
      locale: localeInput,
    })
    .parse(req.body)
  const user = me(req)
  await assertCourse(courseId, user.id, 'editor')
  // Made by AI: only from the pages AI may use.
  const outline = await courseOutline(courseId, user.id, true)
  const source = summarySource(outline.pages, outline.formulas, scope)
  if (!source) throw new HttpError(400, 'There are no pages to summarise.')
  const key = summaryKey(scope)
  const print = fingerprint(source)
  const [kept] = await db
    .select()
    .from(schema.overviewSummaries)
    .where(and(eq(schema.overviewSummaries.courseId, courseId), eq(schema.overviewSummaries.key, key)))
  let row = kept?.fingerprint === print ? kept : undefined
  if (!row) {
    const made = await generateSummary(source, scope, user.id, locale)
    const values = { ...made, fingerprint: print, createdBy: user.id, createdAt: new Date() }
    ;[row] = await db
      .insert(schema.overviewSummaries)
      .values({ courseId, key, ...values })
      .onConflictDoUpdate({
        target: [schema.overviewSummaries.courseId, schema.overviewSummaries.key],
        set: values,
      })
      .returning()
    if (!row) throw new Error('The summary was not saved')
  }
  const body: OverviewSummary = {
    gist: row.gist,
    points: row.points,
    outdated: false,
    createdAt: row.createdAt.toISOString(),
    usage: row.usage,
  }
  res.json(body)
})

const starInput = z.object({ pageId: z.string().uuid(), nodeId: z.string().min(1).max(100) })

/** Star a heading as a key concept. Anyone who can read the page can, as with formula pins. */
overview.post('/stars', async (req, res) => {
  const { pageId, nodeId } = starInput.parse(req.body)
  const user = me(req)
  const page = await loadPage(pageId, user.id)
  if (!pageConcepts(page.content).some((c) => c.nodeId === nodeId))
    throw new HttpError(404, 'Heading not found')
  await db.insert(schema.conceptStars).values({ userId: user.id, pageId, nodeId }).onConflictDoNothing()
  res.status(204).end()
})

overview.delete('/stars', async (req, res) => {
  const { pageId, nodeId } = starInput.parse(req.query)
  const user = me(req)
  await db
    .delete(schema.conceptStars)
    .where(
      and(
        eq(schema.conceptStars.userId, user.id),
        eq(schema.conceptStars.pageId, pageId),
        eq(schema.conceptStars.nodeId, nodeId),
      ),
    )
  res.status(204).end()
})
