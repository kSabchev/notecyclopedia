import { rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileSlug } from '@nc/format'
import { ZipArchive } from 'archiver'
import { eq } from 'drizzle-orm'
import { type Request, type RequestHandler, type Response, Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { assertCourse } from '../access'
import { db, schema } from '../db'
import { env } from '../env'
import { HttpError, me, sendAs } from '../http'
import { errorFields, log } from '../log'
import { readBackupArchive, validateBackupPayloads } from '../services/backup/archive'
import { collectBackup } from '../services/backup/export'
import { MAX_ARCHIVE_SIZE } from '../services/backup/format'
import { restoreBackup } from '../services/backup/import'
import { collectNotes } from '../services/backup/notes'

const upload = multer({
  dest: os.tmpdir(),
  limits: { fileSize: MAX_ARCHIVE_SIZE, files: 1 },
})

const receiveArchive: RequestHandler = (req, res, next) => {
  upload.single('archive')(req, res, (error?: unknown) => {
    if (error instanceof multer.MulterError) {
      next(new HttpError(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400, error.message))
    } else if (error instanceof Error) {
      next(error)
    } else if (error) {
      next(new Error(String(error)))
    } else {
      next()
    }
  })
}

export const backup = Router()

/** When your last backup download finished (null: never). */
backup.get('/status', async (req, res) => {
  const [row] = await db
    .select({ lastBackupAt: schema.user.lastBackupAt })
    .from(schema.user)
    .where(eq(schema.user.id, me(req).id))
  res.json({ lastBackupAt: row?.lastBackupAt ?? null })
})

function startZip(res: Response, name: string) {
  const archive = new ZipArchive({ zlib: { level: 6 } })
  archive.on('error', (error) => res.destroy(error))
  archive.on('warning', (error) => res.destroy(error))
  sendAs(res, name, { type: 'application/zip' })
  res.setHeader('x-content-type-options', 'nosniff')
  archive.pipe(res)
  return archive
}

backup.get('/notes', async (req, res) => {
  const locale = z.enum(['en', 'bg']).default('en').parse(req.query.locale)
  const { documents, images } = await collectNotes(me(req).id, locale)
  const archive = startZip(res, 'notecyclopedia-notes.zip')
  for (const [name, text] of documents) archive.append(text, { name })
  for (const file of images) archive.file(path.join(env.uploadDir, file.storageKey), { name: file.entry })
  await archive.finalize()
})

/** Sends the archive: the manifest and the uploaded files. */
async function sendArchive(
  res: Response,
  name: string,
  { manifestJson, files }: Awaited<ReturnType<typeof collectBackup>>,
) {
  const archive = startZip(res, name)
  archive.append(manifestJson, { name: 'manifest.json' })
  for (const file of files)
    archive.file(path.join(env.uploadDir, file.storageKey), { name: `files/${file.id}` })
  await archive.finalize()
}

backup.get('/export', async (req, res) => {
  const user = me(req)
  const collected = await collectBackup(user.id)
  // Counted as a backup once the whole archive has been sent.
  res.on('finish', () => {
    db.update(schema.user)
      .set({ lastBackupAt: new Date() })
      .where(eq(schema.user.id, user.id))
      .catch((error) => log.warn('backup time not recorded', errorFields(error)))
  })
  await sendArchive(res, `notecyclopedia-backup-${new Date().toISOString().slice(0, 10)}.zip`, collected)
})

/**
 * A course pack (owners and editors): the course without personal data, for students to import as their own copy
 * with Import a backup. `sources=1` adds the uploads its articles were drafted from.
 */
backup.get('/pack/:courseId', async (req, res) => {
  const user = me(req)
  const courseId = z.string().uuid().parse(req.params.courseId)
  const { sources } = z.object({ sources: z.literal('1').optional() }).parse(req.query)
  await assertCourse(courseId, user.id, 'editor')
  const [course] = await db
    .select({ name: schema.courses.name })
    .from(schema.courses)
    .where(eq(schema.courses.id, courseId))
  const collected = await collectBackup(user.id, { courseId, withSources: sources === '1' })
  await sendArchive(res, `${fileSlug(course?.name ?? '', 'course')}-course-pack.zip`, collected)
})

async function withUploadedArchive(req: Request, action: (filePath: string) => Promise<void>) {
  const file = req.file
  if (!file) throw new HttpError(400, 'Choose a backup file')
  try {
    await action(file.path)
  } finally {
    await rm(file.path, { force: true })
  }
}

backup.post('/preview', receiveArchive, async (req, res) => {
  await withUploadedArchive(req, async (filePath) => {
    const { data, entries } = await readBackupArchive(filePath)
    await validateBackupPayloads(data, entries)
    res.json({
      kind: data.kind,
      courseNames: data.courses.map((course) => course.name),
      courses: data.courses.length,
      pages: data.pages.length,
      revisions: data.pages.reduce((count, page) => count + page.revisions.length, 0),
      calculators: data.calculators.length,
      constants: data.constants.length,
      files: data.files.length,
      pastExams: data.pastExams.length,
      courseQuestions: data.courseQuestions.length,
      savedQuestions: data.savedQuestions.length,
      practiceResults: data.practiceResults.length,
      mockExams: data.mockExams.length,
      createdAt: data.createdAt,
    })
  })
})

backup.post('/import', receiveArchive, async (req, res) => {
  const user = me(req)
  await withUploadedArchive(req, async (archivePath) => {
    res.json(await restoreBackup(user.id, archivePath))
  })
})
