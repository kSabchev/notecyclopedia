import { randomUUID } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, rename, rm, stat } from 'node:fs/promises'
import path from 'node:path'
import { type DocJSON, extractFormulas, remapImageFiles, remapPageLinks, withBlockIds } from '@nc/doc'
import { docToText } from '@nc/shared'
import { eq } from 'drizzle-orm'
import { db, schema } from '../../db'
import { env } from '../../env'
import { HttpError } from '../../http'
import { errorFields, log } from '../../log'
import { fileType } from '../file-types'
import { queueIngest, queueReindexPage } from '../jobs'
import { syncReferences, syncTerms } from '../term-index'
import { readBackupArchive, readEntry } from './archive'
import type { BackupData } from './format'

async function insertBatches<T>(values: T[], insert: (batch: T[]) => Promise<unknown>) {
  for (let offset = 0; offset < values.length; offset += 500) {
    await insert(values.slice(offset, offset + 500))
  }
}

/**
 * Restores a backup as copies: new ids for every course, page and file, links and references remapped to the
 * copies, files moved into place only when the database transaction commits. Returns what was restored.
 */
export async function restoreBackup(userId: string, archivePath: string) {
  const { data, entries } = await readBackupArchive(archivePath)
  await mkdir(env.uploadDir, { recursive: true })
  const stagingDir = await mkdtemp(path.join(env.uploadDir, '.backup-import-'))
  const movedFiles: string[] = []
  let committed = false
  try {
    const stagedFiles: {
      file: BackupData['files'][number]
      stagedPath: string
      storageKey: string
    }[] = []
    for (const file of data.files) {
      const extension = path.extname(file.name).toLowerCase()
      const storageKey = `${randomUUID()}${extension}`
      const stagedPath = path.join(stagingDir, storageKey)
      const entry = entries.get(file.entryPath)
      if (!entry) throw new HttpError(400, 'Invalid backup archive')
      await readEntry(entry, file.size, createWriteStream(stagedPath, { flags: 'wx' }))
      const info = await stat(stagedPath)
      if (info.size !== file.size) throw new HttpError(400, 'Invalid backup archive')
      stagedFiles.push({ file, stagedPath, storageKey })
    }

    for (const file of stagedFiles) {
      const destination = path.join(env.uploadDir, file.storageKey)
      await rename(file.stagedPath, destination)
      movedFiles.push(destination)
    }

    const courseMap = new Map(data.courses.map((course) => [course.id, randomUUID()]))
    const pageMap = new Map(data.pages.map((page) => [page.id, randomUUID()]))
    const fileMap = new Map(data.files.map((file) => [file.id, randomUUID()]))
    const calculatorMap = new Map(data.calculators.map((calculator) => [calculator.id, randomUUID()]))

    await db.transaction(async (tx) => {
      if (data.courses.length) {
        await insertBatches(
          data.courses.map((course) => ({
            id: courseMap.get(course.id) as string,
            name: course.name,
            color: course.color,
            description: course.description,
            createdBy: userId,
            createdAt: new Date(),
          })),
          (batch) => tx.insert(schema.courses).values(batch),
        )
        await insertBatches(
          data.courses.map((course, sortOrder) => ({
            courseId: courseMap.get(course.id) as string,
            userId: userId,
            role: 'owner' as const,
            sortOrder,
          })),
          (batch) => tx.insert(schema.courseMembers).values(batch),
        )
      }

      if (data.pages.length) {
        // Image blocks and links between pages point at the imported copies. Backups made before
        // formula and heading ids existed carry blocks without them.
        const toImportedFile = (id: string) => fileMap.get(id)
        const toImportedPage = (id: string) => pageMap.get(id)
        const remap = (doc: DocJSON) => remapPageLinks(remapImageFiles(doc, toImportedFile), toImportedPage)
        for (const page of data.pages) {
          page.content = withBlockIds(remap(page.content)).doc
          for (const revision of page.revisions) revision.content = remap(revision.content)
        }
        const pageOrderByCourse = new Map<string, number>()
        await insertBatches(
          data.pages.map((page) => {
            const sortOrder = pageOrderByCourse.get(page.courseId) ?? 0
            pageOrderByCourse.set(page.courseId, sortOrder + 1)
            return {
              id: pageMap.get(page.id) as string,
              courseId: courseMap.get(page.courseId) as string,
              title: page.title,
              type: page.type,
              lectureNumber: page.lectureNumber,
              sortOrder,
              tags: page.tags,
              content: page.content,
              contentText: docToText(page.content),
              aiVisible: page.aiVisible,
              revision: page.revision,
              createdBy: userId,
              updatedBy: userId,
              createdAt: page.createdAt,
              updatedAt: new Date(),
            }
          }),
          (batch) => tx.insert(schema.pages).values(batch),
        )
        await insertBatches(
          data.pages.flatMap((page) =>
            page.revisions.map((revision) => ({
              pageId: pageMap.get(page.id) as string,
              revision: revision.revision,
              title: revision.title,
              content: revision.content,
              message: revision.message,
              authorId: userId,
              createdAt: revision.createdAt,
            })),
          ),
          (batch) => tx.insert(schema.pageRevisions).values(batch),
        )
        const formulaRows = data.pages.flatMap((page) =>
          extractFormulas(page.content).map((formula, position) => ({
            ...formula,
            pageId: pageMap.get(page.id) as string,
            position,
          })),
        )
        await insertBatches(formulaRows, (batch) => tx.insert(schema.formulas).values(batch))
        for (const page of data.pages) {
          await syncTerms(tx, pageMap.get(page.id) as string, page.content)
          await syncReferences(tx, pageMap.get(page.id) as string, page.content)
        }
      }

      if (stagedFiles.length) {
        await insertBatches(
          stagedFiles.map(({ file, storageKey }) => ({
            id: fileMap.get(file.id) as string,
            courseId: courseMap.get(file.courseId) as string,
            pageId: file.pageId ? (pageMap.get(file.pageId) as string) : null,
            name: file.name,
            mime: fileType(file.name)?.mime ?? 'application/octet-stream',
            size: file.size,
            storageKey,
            lectureNumber: file.lectureNumber,
            status: 'uploaded' as const,
            uploadedBy: userId,
            createdAt: file.createdAt,
          })),
          (batch) => tx.insert(schema.files).values(batch),
        )
        // Pages are restored before the uploads, so the upload each article was drafted from is linked now.
        const restored = new Set(stagedFiles.map(({ file }) => file.id))
        for (const page of data.pages)
          if (page.sourceFileId && restored.has(page.sourceFileId))
            await tx
              .update(schema.pages)
              .set({ sourceFileId: fileMap.get(page.sourceFileId) as string })
              .where(eq(schema.pages.id, pageMap.get(page.id) as string))
      }

      if (data.calculators.length) {
        await insertBatches(
          data.calculators.map((calculator) => ({
            id: calculatorMap.get(calculator.id) as string,
            courseId: calculator.courseId ? (courseMap.get(calculator.courseId) as string) : null,
            ownerId: userId,
            name: calculator.name,
            spec: calculator.spec,
            origin: calculator.origin,
            sourcePageId: calculator.sourcePageId ? (pageMap.get(calculator.sourcePageId) as string) : null,
            lectureNumber: calculator.lectureNumber,
            archivedAt: calculator.archivedAt,
            createdAt: calculator.createdAt,
            updatedAt: new Date(),
          })),
          (batch) => tx.insert(schema.calculators).values(batch),
        )
      }

      if (data.constants.length) {
        await insertBatches(
          data.constants.map((constant) => ({
            courseId: courseMap.get(constant.courseId) as string,
            key: constant.key,
            name: constant.name,
            symbol: constant.symbol,
            value: constant.value,
            unit: constant.unit,
            description: constant.description,
            createdBy: userId,
            createdAt: constant.createdAt,
            updatedAt: new Date(),
          })),
          (batch) => tx.insert(schema.courseConstants).values(batch),
        )
      }

      // New ids up front, so your copies below can point at the restored course questions.
      const courseQuestionIds = data.courseQuestions.map(() => randomUUID())
      await insertBatches(
        data.courseQuestions.map((question, i) => ({
          ...question,
          id: courseQuestionIds[i] as string,
          pageId: pageMap.get(question.pageId) as string,
          createdBy: userId,
        })),
        (batch) => tx.insert(schema.courseQuestions).values(batch),
      )

      const pageCourse = new Map(data.pages.map((p) => [p.id, courseMap.get(p.courseId) as string]))
      const savedIds = data.savedQuestions.map(() => randomUUID())
      await insertBatches(
        data.savedQuestions.map(({ attempts: _, courseQuestion, pageId, ...question }, i) => ({
          ...question,
          id: savedIds[i] as string,
          userId,
          pageId: pageMap.get(pageId) as string,
          courseQuestionId: courseQuestion === null ? null : (courseQuestionIds[courseQuestion] ?? null),
        })),
        (batch) => tx.insert(schema.quizQuestions).values(batch),
      )
      await insertBatches(
        data.savedQuestions.flatMap((question, i) =>
          question.attempts.map((attempt) => ({
            userId,
            courseId: pageCourse.get(question.pageId) as string,
            questionId: savedIds[i] as string,
            rating: attempt.rating,
            createdAt: attempt.createdAt,
          })),
        ),
        (batch) => tx.insert(schema.quizAttempts).values(batch),
      )
      await insertBatches(
        data.practiceResults.map((result) => ({
          userId,
          courseId: courseMap.get(result.courseId) as string,
          calculatorId: result.calculatorId ? (calculatorMap.get(result.calculatorId) ?? null) : null,
          lectureNumber: result.lectureNumber,
          correct: result.correct,
          createdAt: result.createdAt,
        })),
        (batch) => tx.insert(schema.practiceResults).values(batch),
      )
      await insertBatches(
        data.mockExams.map((exam) => ({
          ...exam,
          userId,
          courseId: courseMap.get(exam.courseId) as string,
          questions: exam.questions.map((q) => ({
            ...q,
            pageId: q.pageId ? (pageMap.get(q.pageId) ?? null) : null,
            calculation: q.calculation && {
              ...q.calculation,
              calculatorId: q.calculation.calculatorId
                ? (calculatorMap.get(q.calculation.calculatorId) ?? null)
                : null,
            },
          })),
        })),
        (batch) => tx.insert(schema.mockExams).values(batch),
      )

      for (const exam of data.pastExams) {
        const [made] = await tx
          .insert(schema.pastExams)
          .values({
            courseId: courseMap.get(exam.courseId) as string,
            title: exam.title,
            takenOn: exam.takenOn,
            fileId: exam.fileId ? (fileMap.get(exam.fileId) ?? null) : null,
            createdBy: userId,
            createdAt: exam.createdAt,
          })
          .returning({ id: schema.pastExams.id })
        if (!made || !exam.problems.length) continue
        const problems = await tx
          .insert(schema.pastExamProblems)
          .values(
            exam.problems.map((p, position) => ({
              examId: made.id,
              position,
              label: p.label,
              question: p.question,
              answer: p.answer,
              lectureNumber: p.lectureNumber,
              pageId: p.pageId ? (pageMap.get(p.pageId) ?? null) : null,
            })),
          )
          .returning({ id: schema.pastExamProblems.id, position: schema.pastExamProblems.position })
        const links = problems.flatMap((row) => {
          const id = exam.problems[row.position]?.calculatorId
          const calculatorId = id ? calculatorMap.get(id) : undefined
          return calculatorId ? [{ problemId: row.id, userId, calculatorId }] : []
        })
        if (links.length) await tx.insert(schema.pastExamCalculators).values(links)
      }
    })
    committed = true

    const warnings: string[] = []
    let pageIndexError: unknown = null
    for (const page of data.pages) {
      try {
        await queueReindexPage(pageMap.get(page.id) as string)
      } catch (error) {
        pageIndexError ??= error
      }
    }
    if (pageIndexError) {
      log.warn('restored pages not all indexed', errorFields(pageIndexError))
      warnings.push('page-index')
    }
    let fileQueueError: unknown = null
    for (const file of data.files) {
      try {
        await queueIngest(fileMap.get(file.id) as string)
      } catch (error) {
        fileQueueError ??= error
        break
      }
    }
    if (fileQueueError) {
      log.warn('restored uploads not all queued for indexing', errorFields(fileQueueError))
      warnings.push('file-index')
    }
    return {
      courses: data.courses.length,
      pages: data.pages.length,
      calculators: data.calculators.length,
      constants: data.constants.length,
      files: data.files.length,
      pastExams: data.pastExams.length,
      courseQuestions: data.courseQuestions.length,
      savedQuestions: data.savedQuestions.length,
      practiceResults: data.practiceResults.length,
      mockExams: data.mockExams.length,
      warnings: [...new Set(warnings)],
    }
  } finally {
    if (!committed) await Promise.all(movedFiles.map((file) => rm(file, { force: true })))
    await rm(stagingDir, { recursive: true, force: true })
  }
}
