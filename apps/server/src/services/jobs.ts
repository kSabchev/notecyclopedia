import path from 'node:path'
import { eq } from 'drizzle-orm'
import { PgBoss } from 'pg-boss'
import { db, schema } from '../db'
import { env } from '../env'
import { errorFields, log } from '../log'
import { extractFileText } from './extract'
import { reindexPage, reindexSource } from './indexing'

const INGEST = 'ingest-file'
const REINDEX_PAGE = 'reindex-page'
let boss: PgBoss | null = null

export async function startJobs() {
  if (process.env.NC_DISABLE_BACKGROUND_JOBS === 'true') return
  boss = new PgBoss(env.databaseUrl)
  boss.on('error', (e) => log.error('job queue', errorFields(e)))
  await boss.start()
  await boss.createQueue(INGEST)
  // One queued and one active job per page: the job reads the latest content, so extra saves are dropped.
  await boss.createQueue(REINDEX_PAGE, { policy: 'stately' })
  await boss.work<{ fileId: string }>(INGEST, async (jobs) => {
    for (const job of jobs) await ingestFile(job.data.fileId)
  })
  await boss.work<{ pageId: string }>(REINDEX_PAGE, async (jobs) => {
    for (const job of jobs) await reindexPage(job.data.pageId)
  })
}

/** Rebuild a page's retrieval chunks in the background; runs inline when no job worker is running. */
export async function queueReindexPage(pageId: string) {
  if (!boss) return reindexPage(pageId)
  await boss.send(REINDEX_PAGE, { pageId }, { singletonKey: pageId })
}

export async function queueIngest(fileId: string) {
  if (process.env.NC_DISABLE_BACKGROUND_JOBS === 'true') return
  if (!boss) throw new Error('Job queue not started')
  await boss.send(INGEST, { fileId })
}

async function ingestFile(fileId: string) {
  const [file] = await db.select().from(schema.files).where(eq(schema.files.id, fileId))
  if (!file) return
  await db.update(schema.files).set({ status: 'processing', error: null }).where(eq(schema.files.id, fileId))
  try {
    const text = await extractFileText(
      path.join(env.uploadDir, file.storageKey),
      file.mime,
      file.name,
      file.uploadedBy,
    )
    await db.update(schema.files).set({ text }).where(eq(schema.files.id, fileId))
    await reindexSource('file', file.id, file.courseId, file.name, text)
    await db.update(schema.files).set({ status: 'indexed' }).where(eq(schema.files.id, fileId))
  } catch (e) {
    log.error('upload not indexed', { fileId, ...errorFields(e) })
    await db
      .update(schema.files)
      .set({ status: 'failed', error: (e as Error).message.slice(0, 500) })
      .where(eq(schema.files.id, fileId))
  }
}

export async function stopJobs() {
  await boss?.stop()
}
