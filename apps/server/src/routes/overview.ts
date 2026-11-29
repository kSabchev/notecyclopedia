import { type CourseOverviewData, pageConcepts } from '@nc/shared'
import { and, eq, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse, loadPage } from '../access'
import { db, schema } from '../db'
import { HttpError, me, param } from '../http'

/** The course overview (no AI): concepts and formulas by lecture, and your key-concept stars. */
export const overview = Router()

overview.get('/:courseId', async (req, res) => {
  const courseId = z.string().uuid().parse(param(req, 'courseId'))
  const user = me(req)
  await assertCourse(courseId, user.id)
  const rows = await db
    .select({
      id: schema.pages.id,
      title: schema.pages.title,
      type: schema.pages.type,
      lectureNumber: schema.pages.lectureNumber,
      content: schema.pages.content,
    })
    .from(schema.pages)
    .where(eq(schema.pages.courseId, courseId))
    .orderBy(sql`${schema.pages.lectureNumber} ASC NULLS LAST`, schema.pages.sortOrder, schema.pages.title)
  const stars = await db
    .select({ pageId: schema.conceptStars.pageId, nodeId: schema.conceptStars.nodeId })
    .from(schema.conceptStars)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.conceptStars.pageId))
    .where(and(eq(schema.conceptStars.userId, user.id), eq(schema.pages.courseId, courseId)))
  const starred = new Set(stars.map((s) => `${s.pageId}:${s.nodeId}`))
  // Pinned by this user (pins are personal), as in the formula list.
  const isPinned = sql<boolean>`EXISTS (SELECT 1 FROM formula_pins fp WHERE fp.user_id = ${user.id}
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
    .where(eq(schema.pages.courseId, courseId))
    .orderBy(
      sql`${schema.pages.lectureNumber} ASC NULLS LAST`,
      schema.pages.sortOrder,
      schema.pages.title,
      schema.formulas.position,
    )
  const body: CourseOverviewData = {
    pages: rows.map(({ content, ...page }) => ({
      ...page,
      concepts: pageConcepts(content).map((c) => ({ ...c, starred: starred.has(`${page.id}:${c.nodeId}`) })),
    })),
    formulas,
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
