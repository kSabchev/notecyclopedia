import { type DocJSON, PAGE_TYPES, docToText, markdownBlocks } from '@nc/shared'
import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { assertCourse, loadPage, memberCourseIds } from '../access'
import { db, schema } from '../db'
import { HttpError, fromAiClient, me, param } from '../http'
import { removeSource } from '../services/indexing'
import { queueReindexPage } from '../services/jobs'
import { preparePageContent, syncPageContent } from '../services/page-content'
import { recordVisit } from '../services/study/where-was-i'

export const pages = Router()
export const formulas = Router()

const docSchema = z.object({ type: z.literal('doc'), content: z.array(z.unknown()).optional() }).passthrough()
const pageType = z.enum(PAGE_TYPES)
const lectureNumberSchema = z.number().int().positive().max(2_147_483_647)

const summary = {
  id: schema.pages.id,
  courseId: schema.pages.courseId,
  title: schema.pages.title,
  type: schema.pages.type,
  lectureNumber: schema.pages.lectureNumber,
  tags: schema.pages.tags,
  updatedAt: schema.pages.updatedAt,
  revision: schema.pages.revision,
}

pages.get('/', async (req, res) => {
  const { courseId, limit } = z
    .object({
      courseId: z.string().uuid().optional(),
      limit: z.coerce.number().int().min(1).max(500).default(100),
    })
    .parse(req.query)
  const user = me(req)
  let ids: string[]
  if (courseId) {
    await assertCourse(courseId, user.id)
    ids = [courseId]
  } else ids = await memberCourseIds(user.id)
  if (!ids.length) return res.json([])
  const rows = await db
    .select(summary)
    .from(schema.pages)
    .where(
      and(
        inArray(schema.pages.courseId, ids),
        fromAiClient(req) ? eq(schema.pages.aiVisible, true) : undefined,
      ),
    )
    .orderBy(
      ...(courseId
        ? [asc(schema.pages.sortOrder), desc(schema.pages.updatedAt)]
        : [desc(schema.pages.updatedAt)]),
    )
    .limit(limit)
  res.json(rows)
})

pages.post('/', async (req, res) => {
  const body = z
    .object({
      courseId: z.string().uuid(),
      sourceFileId: z.string().uuid().optional(),
      title: z.string().trim().min(1).max(200),
      type: pageType.default('note'),
      lectureNumber: lectureNumberSchema.nullable().default(null),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
      content: docSchema.default({ type: 'doc', content: [] }),
      aiVisible: z.boolean().default(true),
    })
    .parse(req.body)
  const user = me(req)
  await assertCourse(body.courseId, user.id, 'editor')
  // A page made by an AI client is one the AI may read back, and is not linked to an upload.
  if (fromAiClient(req)) Object.assign(body, { aiVisible: true, sourceFileId: undefined })
  const { sourceFileId, ...pageBody } = body
  const content = preparePageContent(body.content as DocJSON)
  const page = await db.transaction(async (tx) => {
    const [last] = await tx
      .select({ sortOrder: sql<number>`coalesce(max(${schema.pages.sortOrder}), -1) + 1` })
      .from(schema.pages)
      .where(eq(schema.pages.courseId, body.courseId))
    const [p] = await tx
      .insert(schema.pages)
      .values({
        ...pageBody,
        sortOrder: last?.sortOrder ?? 0,
        content,
        contentText: docToText(content),
        createdBy: user.id,
        updatedBy: user.id,
      })
      .returning()
    if (!p) throw new Error('insert failed')
    await tx.insert(schema.pageRevisions).values({
      pageId: p.id,
      revision: 1,
      title: p.title,
      content,
      message: req.tokenName ? `Created by ${req.tokenName}` : 'Created',
      authorId: user.id,
    })
    if (sourceFileId) {
      const [linkedFile] = await tx
        .update(schema.files)
        .set({ pageId: p.id })
        .where(and(eq(schema.files.id, sourceFileId), eq(schema.files.courseId, body.courseId)))
        .returning({ id: schema.files.id })
      if (!linkedFile) throw new HttpError(400, 'Source file is not in this course')
    }
    await syncPageContent(tx, p, content)
    return p
  })
  await queueReindexPage(page.id)
  res.status(201).json(page)
})

/** Pages that link to this page or to a term on it, among the pages the user can read. */
pages.get('/:id/references', async (req, res) => {
  const user = me(req)
  const page = await loadPage(param(req, 'id'), user.id)
  const ids = await memberCourseIds(user.id)
  const rows = await db
    .select({
      sourcePageId: schema.pageReferences.sourcePageId,
      sourceTitle: schema.pages.title,
      sourceType: schema.pages.type,
      targetNodeId: schema.pageReferences.targetNodeId,
    })
    .from(schema.pageReferences)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.pageReferences.sourcePageId))
    .where(and(eq(schema.pageReferences.targetPageId, page.id), inArray(schema.pages.courseId, ids)))
    .orderBy(schema.pages.title)
  res.json(rows)
})

/** Remember that the user opened the page, for "Where was I" on the home page. */
pages.post('/:id/visit', async (req, res) => {
  const user = me(req)
  const page = await loadPage(param(req, 'id'), user.id)
  await recordVisit(user.id, page.id)
  res.status(204).end()
})

pages.get('/:id', async (req, res) => {
  const page = await loadPage(param(req, 'id'), me(req).id)
  if (fromAiClient(req) && !page.aiVisible) throw new HttpError(403, 'This page is not shared with AI.')
  const { contentText: _omit, ...rest } = page
  res.json(rest)
})

pages.put('/order', async (req, res) => {
  const user = me(req)
  const { courseId, pageIds } = z
    .object({
      courseId: z.string().uuid(),
      pageIds: z.array(z.string().uuid()).max(500),
    })
    .parse(req.body)
  await assertCourse(courseId, user.id, 'editor')
  if (new Set(pageIds).size !== pageIds.length) throw new HttpError(400, 'Page order contains duplicates')
  const pagesInCourse = await db
    .select({ id: schema.pages.id })
    .from(schema.pages)
    .where(eq(schema.pages.courseId, courseId))
  if (pagesInCourse.length !== pageIds.length || pagesInCourse.some((page) => !pageIds.includes(page.id)))
    throw new HttpError(400, 'Page order must include all pages in this course')

  await db.transaction(async (tx) => {
    for (const [sortOrder, pageId] of pageIds.entries())
      await tx
        .update(schema.pages)
        .set({ sortOrder })
        .where(and(eq(schema.pages.id, pageId), eq(schema.pages.courseId, courseId)))
  })
  res.status(204).end()
})

pages.post('/:id/move', async (req, res) => {
  const user = me(req)
  const current = await loadPage(param(req, 'id'), user.id, 'editor')
  const { courseId } = z.object({ courseId: z.string().uuid() }).parse(req.body)
  if (courseId === current.courseId) throw new HttpError(400, 'Page is already in this course')
  await assertCourse(courseId, user.id, 'editor')

  const moved = await db.transaction(async (tx) => {
    const [last] = await tx
      .select({ sortOrder: sql<number>`coalesce(max(${schema.pages.sortOrder}), -1) + 1` })
      .from(schema.pages)
      .where(eq(schema.pages.courseId, courseId))
    const linkedFiles = await tx
      .select({ id: schema.files.id })
      .from(schema.files)
      .where(and(eq(schema.files.pageId, current.id), eq(schema.files.courseId, current.courseId)))
    const linkedFileIds = linkedFiles.map((file) => file.id)
    const [page] = await tx
      .update(schema.pages)
      .set({ courseId, sortOrder: last?.sortOrder ?? 0, updatedAt: new Date(), updatedBy: user.id })
      .where(
        and(
          eq(schema.pages.id, current.id),
          eq(schema.pages.courseId, current.courseId),
          eq(schema.pages.revision, current.revision),
        ),
      )
      .returning()
    if (!page) throw new HttpError(409, 'This page changed while it was being moved. Reload and try again.')

    if (linkedFileIds.length) {
      // A moved original no longer marks a lecture: the number may be taken in the other course.
      await tx
        .update(schema.files)
        .set({ courseId, lectureNumber: null })
        .where(inArray(schema.files.id, linkedFileIds))
      await tx
        .update(schema.chunks)
        .set({ courseId })
        .where(
          and(
            eq(schema.chunks.sourceType, 'file'),
            inArray(schema.chunks.sourceId, linkedFileIds),
            eq(schema.chunks.courseId, current.courseId),
          ),
        )
    }
    await tx
      .update(schema.chunks)
      .set({ courseId })
      .where(
        and(
          eq(schema.chunks.sourceType, 'page'),
          eq(schema.chunks.sourceId, current.id),
          eq(schema.chunks.courseId, current.courseId),
        ),
      )
    await tx
      .update(schema.calculators)
      // The page keeps its lecture number, so a tag that matches it still holds; any other means nothing there.
      .set({
        courseId,
        lectureNumber: sql`case when ${schema.calculators.lectureNumber} = ${current.lectureNumber} then ${schema.calculators.lectureNumber} else null end`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(schema.calculators.sourcePageId, current.id),
          eq(schema.calculators.courseId, current.courseId),
          // Tags are personal: yours follow the page; a classmate's keep theirs.
          eq(schema.calculators.ownerId, user.id),
        ),
      )
    return page
  })

  const { contentText: _omit, ...rest } = moved
  res.json(rest)
})

pages.put('/:id', async (req, res) => {
  const user = me(req)
  const current = await loadPage(param(req, 'id'), user.id, 'editor')
  const body = z
    .object({
      title: z.string().trim().min(1).max(200),
      type: pageType,
      lectureNumber: lectureNumberSchema.nullable(),
      tags: z.array(z.string().trim().min(1).max(40)).max(20),
      content: docSchema,
      aiVisible: z.boolean(),
      message: z.string().max(300).optional(),
      /** The revision the editor started from; a mismatch means someone else saved in between. */
      baseRevision: z.number().int(),
    })
    .parse(req.body)
  const { baseRevision, message, ...fields } = body
  const page = await saveRevision(
    current,
    baseRevision,
    { ...fields, content: body.content as DocJSON },
    {
      userId: user.id,
      message: message ?? null,
    },
  )
  const { contentText: _omit, ...rest } = page
  res.json(rest)
})

/**
 * Add a section at the end of a page: a heading and Markdown with LaTeX, as AI answers are written. Saved as the next
 * revision, named after the token that added it, so it shows in the page's history and can be undone there.
 */
pages.post('/:id/append', async (req, res) => {
  const user = me(req)
  const current = await loadPage(param(req, 'id'), user.id, 'editor')
  if (fromAiClient(req) && !current.aiVisible) throw new HttpError(403, 'This page is not shared with AI.')
  const body = z
    .object({
      heading: z.string().trim().min(1).max(200),
      markdown: z.string().trim().min(1).max(50_000),
      /** The revision the addition was written against; left out, it is added to the latest. */
      baseRevision: z.number().int().optional(),
    })
    .parse(req.body)
  const content = current.content as DocJSON
  const page = await saveRevision(
    current,
    body.baseRevision ?? current.revision,
    {
      title: current.title,
      type: current.type,
      lectureNumber: current.lectureNumber,
      tags: current.tags,
      aiVisible: current.aiVisible,
      content: {
        ...content,
        content: [
          ...(content.content ?? []),
          { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: body.heading }] },
          ...(markdownBlocks(body.markdown) as NonNullable<DocJSON['content']>),
        ],
      },
    },
    { userId: user.id, message: `Added by ${req.tokenName ?? 'you'}: ${body.heading}`.slice(0, 300) },
  )
  const { contentText: _omit, ...rest } = page
  res.json(rest)
})

const conflictMessage = 'This page was changed by someone else. Reload to see their version.'

/**
 * Save new page fields as the next revision: checks for conflicting saves, records the revision,
 * updates the formula index and queues retrieval reindexing.
 */
export async function saveRevision(
  current: typeof schema.pages.$inferSelect,
  baseRevision: number,
  fields: Pick<
    typeof schema.pages.$inferInsert,
    'title' | 'type' | 'lectureNumber' | 'tags' | 'aiVisible'
  > & { content: DocJSON },
  meta: { userId: string; message: string | null },
) {
  if (baseRevision !== current.revision) throw new HttpError(409, conflictMessage)
  const content = preparePageContent(fields.content)
  const revision = current.revision + 1
  const page = await db.transaction(async (tx) => {
    const [p] = await tx
      .update(schema.pages)
      .set({
        ...fields,
        content,
        contentText: docToText(content),
        revision,
        updatedBy: meta.userId,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.pages.id, current.id), eq(schema.pages.revision, current.revision)))
      .returning()
    if (!p) throw new HttpError(409, conflictMessage)
    await tx.insert(schema.pageRevisions).values({
      pageId: p.id,
      revision,
      title: p.title,
      content,
      message: meta.message,
      authorId: meta.userId,
    })
    await syncPageContent(tx, p, content)
    return p
  })
  await queueReindexPage(page.id)
  return page
}

pages.delete('/:id', async (req, res) => {
  const page = await loadPage(param(req, 'id'), me(req).id, 'editor')
  await removeSource('page', page.id)
  await db.delete(schema.pages).where(eq(schema.pages.id, page.id))
  res.status(204).end()
})

pages.get('/:id/revisions', async (req, res) => {
  const page = await loadPage(param(req, 'id'), me(req).id)
  const rows = await db
    .select({
      id: schema.pageRevisions.id,
      revision: schema.pageRevisions.revision,
      title: schema.pageRevisions.title,
      message: schema.pageRevisions.message,
      authorName: schema.user.name,
      createdAt: schema.pageRevisions.createdAt,
    })
    .from(schema.pageRevisions)
    .innerJoin(schema.user, eq(schema.user.id, schema.pageRevisions.authorId))
    .where(eq(schema.pageRevisions.pageId, page.id))
    .orderBy(desc(schema.pageRevisions.revision))
  res.json(rows)
})

async function loadRevision(pageId: string, rev: string) {
  const revision = z.coerce.number().int().positive().safeParse(rev)
  if (!revision.success) throw new HttpError(404, 'Revision not found')
  const [row] = await db
    .select()
    .from(schema.pageRevisions)
    .where(and(eq(schema.pageRevisions.pageId, pageId), eq(schema.pageRevisions.revision, revision.data)))
  if (!row) throw new HttpError(404, 'Revision not found')
  return row
}

pages.get('/:id/revisions/:rev', async (req, res) => {
  const page = await loadPage(param(req, 'id'), me(req).id)
  res.json(await loadRevision(page.id, param(req, 'rev')))
})

/** Make an earlier revision's title and content current again, as a new revision. */
pages.post('/:id/revisions/:rev/restore', async (req, res) => {
  const user = me(req)
  const current = await loadPage(param(req, 'id'), user.id, 'editor')
  const body = z
    .object({ baseRevision: z.number().int(), message: z.string().max(300).optional() })
    .parse(req.body)
  const old = await loadRevision(current.id, param(req, 'rev'))
  const page = await saveRevision(
    current,
    body.baseRevision,
    {
      title: old.title,
      type: current.type,
      lectureNumber: current.lectureNumber,
      tags: current.tags,
      aiVisible: current.aiVisible,
      content: old.content,
    },
    { userId: user.id, message: body.message ?? `Restored revision ${old.revision}` },
  )
  const { contentText: _omit, ...rest } = page
  res.json(rest)
})

/** Formula index across all courses the user can read, in course and lecture order. */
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
