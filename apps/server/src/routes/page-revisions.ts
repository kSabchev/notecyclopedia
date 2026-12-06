import { and, desc, eq } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { loadPage } from '../access'
import { db, schema } from '../db'
import { HttpError, me, param } from '../http'
import { saveRevision } from '../services/page-revisions'

/** A page's history: its revisions, one of them, and restoring one. Mounted at /pages, next to `pages`. */
export const pageRevisions = Router()

pageRevisions.get('/:id/revisions', async (req, res) => {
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

pageRevisions.get('/:id/revisions/:rev', async (req, res) => {
  const page = await loadPage(param(req, 'id'), me(req).id)
  res.json(await loadRevision(page.id, param(req, 'rev')))
})

/** Make an earlier revision's title and content current again, as a new revision. */
pageRevisions.post('/:id/revisions/:rev/restore', async (req, res) => {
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
