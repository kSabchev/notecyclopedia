import type { DocJSON } from '@nc/doc'
import { docToText } from '@nc/shared'
import { and, eq } from 'drizzle-orm'
import { db, schema } from '../db'
import { HttpError } from '../http'
import { queueReindexPage } from './jobs'
import { preparePageContent, syncPageContent } from './page-content'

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
