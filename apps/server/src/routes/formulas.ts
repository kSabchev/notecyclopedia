import { and, eq, inArray, isNull, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { loadPage, memberCourseIds } from '../access'
import { db, schema } from '../db'
import { HttpError, fromAiClient, me } from '../http'

/** The formula index, formula pins, and where else a formula appears. */
export const formulas = Router()

/** Pin a formula to your home page, or unpin it. Pins are personal: any member of the course may pin. */
const pinInput = z.object({ pageId: z.string().uuid(), nodeId: z.string().min(1).max(100) })

formulas.post('/pins', async (req, res) => {
  const { pageId, nodeId } = pinInput.parse(req.body)
  const user = me(req)
  await loadPage(pageId, user.id)
  const [formula] = await db
    .select({ id: schema.formulas.id })
    .from(schema.formulas)
    .where(and(eq(schema.formulas.pageId, pageId), eq(schema.formulas.nodeId, nodeId)))
  if (!formula) throw new HttpError(404, 'Formula not found')
  await db.insert(schema.formulaPins).values({ userId: user.id, pageId, nodeId }).onConflictDoNothing()
  res.status(204).end()
})

formulas.delete('/pins', async (req, res) => {
  const { pageId, nodeId } = pinInput.parse(req.query)
  const user = me(req)
  await db
    .delete(schema.formulaPins)
    .where(
      and(
        eq(schema.formulaPins.userId, user.id),
        eq(schema.formulaPins.pageId, pageId),
        eq(schema.formulaPins.nodeId, nodeId),
      ),
    )
  res.status(204).end()
})

/** Formula index across all courses the user can read, in course and lecture order. */
formulas.get('/', async (req, res) => {
  const { pinned } = z.object({ pinned: z.enum(['1', '0']).optional() }).parse(req.query)
  const user = me(req)
  const ids = await memberCourseIds(user.id)
  // Pinned by this user (pins are personal).
  const isPinned = sql<boolean>`EXISTS (SELECT 1 FROM formula_pins fp WHERE fp.user_id = ${user.id}
    AND fp.page_id = ${schema.formulas.pageId} AND fp.node_id = ${schema.formulas.nodeId})`
  if (!ids.length) return res.json([])
  const rows = await db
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
    .where(
      and(
        inArray(schema.pages.courseId, ids),
        pinned === '1' ? isPinned : undefined,
        fromAiClient(req) ? eq(schema.pages.aiVisible, true) : undefined,
      ),
    )
    .orderBy(
      sql`${schema.pages.lectureNumber} ASC NULLS LAST`,
      schema.pages.sortOrder,
      schema.pages.title,
      schema.formulas.position,
    )
  res.json(rows)
})

/**
 * For a formula card: other places the same formula appears (LaTeX compared without spaces) in the user's courses,
 * and the calculators made from its page.
 */
formulas.get('/related', async (req, res) => {
  const { pageId, nodeId } = z
    .object({ pageId: z.string().uuid(), nodeId: z.string().min(1).max(100) })
    .parse(req.query)
  const user = me(req)
  await loadPage(pageId, user.id)
  const [formula] = await db
    .select({ latex: schema.formulas.latex })
    .from(schema.formulas)
    .where(and(eq(schema.formulas.pageId, pageId), eq(schema.formulas.nodeId, nodeId)))
  if (!formula) throw new HttpError(404, 'Formula not found')
  const ids = await memberCourseIds(user.id)
  const compact = (column: unknown) => sql`regexp_replace(${column}, '[[:space:]]+', '', 'g')`
  const elsewhere = await db
    .select({
      pageId: schema.formulas.pageId,
      nodeId: schema.formulas.nodeId,
      pageTitle: schema.pages.title,
      pageType: schema.pages.type,
      lectureNumber: schema.pages.lectureNumber,
    })
    .from(schema.formulas)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.formulas.pageId))
    .where(
      and(
        inArray(schema.pages.courseId, ids),
        sql`${compact(schema.formulas.latex)} = ${compact(formula.latex)}`,
        sql`NOT (${schema.formulas.pageId} = ${pageId} AND ${schema.formulas.nodeId} = ${nodeId})`,
      ),
    )
    .orderBy(sql`${schema.pages.lectureNumber} ASC NULLS LAST`, schema.pages.title)
    .limit(20)
  const calculators = await db
    .select({ id: schema.calculators.id, name: schema.calculators.name })
    .from(schema.calculators)
    .where(
      and(
        eq(schema.calculators.sourcePageId, pageId),
        // Calculators are personal: yours, not archived.
        eq(schema.calculators.ownerId, user.id),
        isNull(schema.calculators.archivedAt),
      ),
    )
    .orderBy(schema.calculators.name)
  res.json({ elsewhere, calculators })
})
