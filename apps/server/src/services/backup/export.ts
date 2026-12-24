import { access, stat } from 'node:fs/promises'
import path from 'node:path'
import { type DocJSON, imageFileIds } from '@nc/doc'
import { and, asc, eq, inArray, or } from 'drizzle-orm'
import { memberCourseIds } from '../../access'
import { db, schema } from '../../db'
import { env } from '../../env'
import { HttpError } from '../../http'
import { listPastExams } from '../study/past-exams'
import { formatManifest, validateBackupManifest } from './archive'
import { type BackupData, FORMAT, MAX_FILE_SIZE, MAX_MANIFEST_SIZE, MAX_TOTAL_SIZE, VERSION } from './format'

/** A course pack: one course to hand to students, without personal data. */
export interface PackOptions {
  courseId: string
  /** Also the uploads the course's articles were drafted from (the lecture originals always go). */
  withSources: boolean
}

/**
 * Everything a user can back up: their courses with pages, revisions, constants and uploads, and their own
 * calculators. Checks every uploaded file is still on disk, so the archive is complete.
 *
 * With `pack`, a course pack instead: that course only, each page as it is now (no history), the lecture originals,
 * the images its pages show and (with `withSources`) the uploads its articles were drafted from, your calculators
 * tagged with it, its course questions, and its past exams without your calculator links. No members, plans, personal
 * questions or AI threads.
 */
/**
 * The uploads a pack carries: the lecture originals, the images its pages show, and with `withSources` the uploads its
 * articles were drafted from.
 */
function packFileIds(
  pages: { content: DocJSON; sourceFileId: string | null }[],
  files: { id: string; lectureNumber: number | null }[],
  withSources: boolean,
) {
  const ids = new Set(files.filter((file) => file.lectureNumber !== null).map((file) => file.id))
  for (const page of pages) {
    for (const id of imageFileIds(page.content)) ids.add(id)
    if (withSources && page.sourceFileId) ids.add(page.sourceFileId)
  }
  const ofCourse = new Set(files.map((file) => file.id))
  return new Set([...ids].filter((id) => ofCourse.has(id)))
}

export async function collectBackup(userId: string, pack?: PackOptions) {
  const courseIds = pack ? [pack.courseId] : await memberCourseIds(userId)
  const courses = courseIds.length
    ? await db
        .select({
          id: schema.courses.id,
          name: schema.courses.name,
          color: schema.courses.color,
          description: schema.courses.description,
          createdAt: schema.courses.createdAt,
        })
        .from(schema.courseMembers)
        .innerJoin(schema.courses, eq(schema.courses.id, schema.courseMembers.courseId))
        .where(
          and(
            eq(schema.courseMembers.userId, userId),
            pack ? eq(schema.courseMembers.courseId, pack.courseId) : undefined,
          ),
        )
        .orderBy(asc(schema.courseMembers.sortOrder), asc(schema.courses.name))
    : []
  const pages = courseIds.length
    ? await db
        .select()
        .from(schema.pages)
        .where(inArray(schema.pages.courseId, courseIds))
        .orderBy(asc(schema.pages.courseId), asc(schema.pages.sortOrder), asc(schema.pages.id))
    : []
  const pageIds = pages.map((page) => page.id)
  const revisions = pack
    ? []
    : pageIds.length
      ? await db
          .select()
          .from(schema.pageRevisions)
          .where(inArray(schema.pageRevisions.pageId, pageIds))
          .orderBy(schema.pageRevisions.pageId, schema.pageRevisions.revision)
      : []
  const allFiles = courseIds.length
    ? await db.select().from(schema.files).where(inArray(schema.files.courseId, courseIds))
    : []
  const packed = pack && packFileIds(pages, allFiles, pack.withSources)
  const files = packed ? allFiles.filter((file) => packed.has(file.id)) : allFiles
  const calculators = await db
    .select()
    .from(schema.calculators)
    .where(
      or(
        // Calculators are personal: yours only, whatever their course tag; in a pack, those tagged with its course.
        and(
          eq(schema.calculators.ownerId, userId),
          pack ? eq(schema.calculators.courseId, pack.courseId) : undefined,
        ),
      ),
    )
  const constants = courseIds.length
    ? await db
        .select()
        .from(schema.courseConstants)
        .where(inArray(schema.courseConstants.courseId, courseIds))
    : []

  const pastExams = (await Promise.all(courseIds.map((id) => listPastExams(id, userId)))).flat()
  const courseQuestions = pageIds.length
    ? await db
        .select()
        .from(schema.courseQuestions)
        .where(inArray(schema.courseQuestions.pageId, pageIds))
        .orderBy(asc(schema.courseQuestions.createdAt), asc(schema.courseQuestions.id))
    : []
  const courseQuestionIndex = new Map(courseQuestions.map((q, i) => [q.id, i]))
  // Your saved questions and their attempts are personal: in your backup only, never in a pack.
  const saved =
    !pack && pageIds.length
      ? await db
          .select()
          .from(schema.quizQuestions)
          .where(and(eq(schema.quizQuestions.userId, userId), inArray(schema.quizQuestions.pageId, pageIds)))
          .orderBy(asc(schema.quizQuestions.createdAt), asc(schema.quizQuestions.id))
      : []
  const attempts = saved.length
    ? await db
        .select()
        .from(schema.quizAttempts)
        .where(
          and(
            eq(schema.quizAttempts.userId, userId),
            inArray(schema.quizAttempts.courseId, courseIds),
            inArray(
              schema.quizAttempts.questionId,
              saved.map((q) => q.id),
            ),
          ),
        )
        .orderBy(asc(schema.quizAttempts.createdAt))
    : []
  const attemptsOf = new Map<string, { rating: 'got' | 'missed'; createdAt: Date }[]>()
  for (const a of attempts)
    attemptsOf.set(a.questionId, [
      ...(attemptsOf.get(a.questionId) ?? []),
      { rating: a.rating, createdAt: a.createdAt },
    ])

  // Your practice problem results are personal too.
  const practiceResults =
    !pack && courseIds.length
      ? await db
          .select()
          .from(schema.practiceResults)
          .where(
            and(
              eq(schema.practiceResults.userId, userId),
              inArray(schema.practiceResults.courseId, courseIds),
            ),
          )
          .orderBy(asc(schema.practiceResults.createdAt), asc(schema.practiceResults.id))
      : []
  // So are your mock exams.
  const mockExams =
    !pack && courseIds.length
      ? await db
          .select()
          .from(schema.mockExams)
          .where(and(eq(schema.mockExams.userId, userId), inArray(schema.mockExams.courseId, courseIds)))
          .orderBy(asc(schema.mockExams.startedAt), asc(schema.mockExams.id))
      : []
  const exportedCalculators = new Set(calculators.map((c) => c.id))

  const revisionsByPage = new Map<string, typeof revisions>()
  for (const revision of revisions) {
    const list = revisionsByPage.get(revision.pageId) ?? []
    list.push(revision)
    revisionsByPage.set(revision.pageId, list)
  }
  const manifest: BackupData = {
    format: FORMAT,
    version: VERSION,
    kind: pack ? 'course-pack' : 'backup',
    createdAt: new Date(),
    courses: courses.map(({ id, name, color, description, createdAt }) => ({
      id,
      name,
      color,
      description,
      createdAt,
    })),
    pages: pages.map(
      ({
        id,
        courseId,
        title,
        type,
        lectureNumber,
        tags,
        content,
        aiVisible,
        sourceFileId,
        revision,
        createdAt,
        updatedAt,
      }) => ({
        id,
        courseId,
        title,
        type,
        lectureNumber,
        tags,
        content,
        aiVisible,
        // An article's upload that is not in the pack is left out of the link too.
        sourceFileId: sourceFileId && (!packed || packed.has(sourceFileId)) ? sourceFileId : null,
        // A pack has each page as it is now, as its only revision.
        revision: pack ? 1 : revision,
        createdAt,
        updatedAt,
        revisions: pack
          ? [{ revision: 1, title, content, message: null, createdAt: updatedAt }]
          : (revisionsByPage.get(id) ?? []).map(({ revision, title, content, message, createdAt }) => ({
              revision,
              title,
              content,
              message,
              createdAt,
            })),
      }),
    ),
    calculators: calculators.map(
      ({
        id,
        courseId,
        name,
        spec,
        origin,
        sourcePageId,
        lectureNumber,
        archivedAt,
        createdAt,
        updatedAt,
      }) => ({
        id,
        // A tag of a course not in the backup (one you left) is dropped.
        courseId: courseId && courseIds.includes(courseId) ? courseId : null,
        archivedAt,
        name,
        spec,
        origin,
        sourcePageId: sourcePageId && pageIds.includes(sourcePageId) ? sourcePageId : null,
        lectureNumber: courseId && courseIds.includes(courseId) ? lectureNumber : null,
        createdAt,
        updatedAt,
      }),
    ),
    constants: constants.map(
      ({ id, courseId, key, name, symbol, value, unit, description, createdAt, updatedAt }) => ({
        id,
        courseId,
        key,
        name,
        symbol,
        value,
        unit,
        description,
        createdAt,
        updatedAt,
      }),
    ),
    files: files.map(({ id, courseId, pageId, name, mime, size, lectureNumber, createdAt }) => ({
      id,
      courseId,
      pageId,
      name,
      mime,
      size,
      lectureNumber,
      entryPath: `files/${id}`,
      createdAt,
    })),
    courseQuestions: courseQuestions.map(
      ({ pageId, nodeId, section, sectionHash, question, answer, createdAt }) => ({
        pageId,
        nodeId,
        section,
        sectionHash,
        question,
        answer,
        createdAt,
      }),
    ),
    savedQuestions: saved.map((q) => ({
      pageId: q.pageId,
      nodeId: q.nodeId,
      section: q.section,
      sectionHash: q.sectionHash,
      question: q.question,
      answer: q.answer,
      rating: q.rating,
      ratedAt: q.ratedAt,
      gotCount: q.gotCount,
      confirmedAt: q.confirmedAt,
      servedAt: q.servedAt,
      courseQuestion: q.courseQuestionId ? (courseQuestionIndex.get(q.courseQuestionId) ?? null) : null,
      createdAt: q.createdAt,
      attempts: attemptsOf.get(q.id) ?? [],
    })),
    practiceResults: practiceResults.map((r) => ({
      courseId: r.courseId,
      calculatorId: r.calculatorId && exportedCalculators.has(r.calculatorId) ? r.calculatorId : null,
      lectureNumber: r.lectureNumber,
      correct: r.correct,
      createdAt: r.createdAt,
    })),
    mockExams: mockExams.map((exam) => ({
      courseId: exam.courseId,
      lectures: exam.lectures,
      minutes: exam.minutes,
      questions: exam.questions.map((q) => ({
        ...q,
        // A page or calculator deleted since is left out of the link; the question keeps its text.
        pageId: q.pageId && pageIds.includes(q.pageId) ? q.pageId : null,
        calculation: q.calculation && {
          ...q.calculation,
          calculatorId:
            q.calculation.calculatorId && exportedCalculators.has(q.calculation.calculatorId)
              ? q.calculation.calculatorId
              : null,
        },
      })),
      answers: exam.answers,
      results: exam.results,
      startedAt: exam.startedAt,
      submittedAt: exam.submittedAt,
      gradedAt: exam.gradedAt,
    })),
    pastExams: pastExams.map((exam) => ({
      courseId: exam.courseId,
      title: exam.title,
      takenOn: exam.takenOn,
      fileId: exam.fileId,
      createdAt: new Date(exam.createdAt),
      problems: exam.problems.map((p) => ({
        label: p.label,
        question: p.question,
        answer: p.answer,
        lectureNumber: p.lectureNumber,
        pageId: p.pageId,
        // Your calculator links are personal: a pack leaves them out.
        calculatorId: pack ? null : (p.calculator?.id ?? null),
      })),
    })),
  }

  const manifestJson = formatManifest(manifest)
  const manifestSize = Buffer.byteLength(manifestJson)
  const filesSize = files.reduce((total, file) => total + file.size, 0)
  const parsedManifest = validateBackupManifest(manifestJson)
  if (
    manifestSize > MAX_MANIFEST_SIZE ||
    filesSize + manifestSize > MAX_TOTAL_SIZE ||
    files.some((file) => file.size > MAX_FILE_SIZE) ||
    !parsedManifest.success
  )
    throw new HttpError(413, 'Your data exceeds the supported backup size or item limits')

  await checkStoredFiles(files)
  return { manifestJson, files }
}

export async function checkStoredFiles(files: { storageKey: string; name: string; size: number }[]) {
  for (const file of files) {
    if (path.basename(file.storageKey) !== file.storageKey) throw new Error('Invalid stored file path')
    try {
      const fullPath = path.join(env.uploadDir, file.storageKey)
      await access(fullPath)
      const info = await stat(fullPath)
      if (!info.isFile() || info.size !== file.size) throw new Error('Stored file size mismatch')
    } catch {
      throw new HttpError(409, `Cannot export missing uploaded file: ${file.name}`)
    }
  }
}
