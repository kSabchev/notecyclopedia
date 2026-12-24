import { calculatorSpecSchema } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import { BUILT_IN_CONSTANTS, MOCK_EXAM_ANSWER_MAX, MOCK_EXAM_GRADES, PAGE_TYPES } from '@nc/shared'
import { MAX_EXAM_PROBLEMS, MAX_PROBLEM_TEXT, isCalendarDate } from '@nc/study'
import { z } from 'zod'

const gradeSchema = z.enum(MOCK_EXAM_GRADES)
const unitSchema = z.string().max(40).optional()

/** The backup archive format: a manifest (validated here) and the uploaded files. */

export const FORMAT = 'notecyclopedia-backup'
export const VERSION = 1
export const MAX_ARCHIVE_SIZE = 2 * 1024 * 1024 * 1024
export const MAX_TOTAL_SIZE = 2 * 1024 * 1024 * 1024
export const MAX_FILE_SIZE = 100 * 1024 * 1024
export const MAX_MANIFEST_SIZE = 100 * 1024 * 1024

export const docSchema = z
  .object({ type: z.literal('doc'), content: z.array(z.unknown()).optional() })
  .passthrough()
  .transform((doc) => doc as DocJSON)
export const lectureNumberSchema = z.number().int().positive().max(2_147_483_647)

export const timestampSchema = z
  .string()
  .datetime()
  .transform((value) => new Date(value))
const backupObjectSchema = z.object({
  format: z.literal(FORMAT),
  version: z.literal(VERSION),
  /** A course pack is one course without personal data, for students to import; older archives are backups. */
  kind: z.enum(['backup', 'course-pack']).default('backup'),
  createdAt: timestampSchema,
  courses: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(1).max(120),
        color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
        description: z.string().max(2000).nullable(),
        createdAt: timestampSchema,
      }),
    )
    .max(1000),
  pages: z
    .array(
      z.object({
        id: z.string().uuid(),
        courseId: z.string().uuid(),
        title: z.string().min(1).max(200),
        type: z.enum(PAGE_TYPES),
        lectureNumber: lectureNumberSchema.nullable().optional().default(null),
        tags: z.array(z.string().min(1).max(40)).max(20),
        content: docSchema,
        aiVisible: z.boolean(),
        /** The upload it was drafted from; missing in backups made before it was recorded. */
        sourceFileId: z.string().uuid().nullable().optional().default(null),
        revision: z.number().int().positive(),
        createdAt: timestampSchema,
        updatedAt: timestampSchema,
        revisions: z
          .array(
            z.object({
              revision: z.number().int().positive(),
              title: z.string().min(1).max(200),
              content: docSchema,
              message: z.string().nullable(),
              createdAt: timestampSchema,
            }),
          )
          .min(1)
          .max(10_000),
      }),
    )
    .max(20_000),
  calculators: z
    .array(
      z.object({
        id: z.string().uuid(),
        courseId: z.string().uuid().nullable(),
        name: z.string().min(1).max(200),
        spec: calculatorSpecSchema,
        origin: z.enum(['manual', 'ai']),
        sourcePageId: z.string().uuid().nullable(),
        /** Older backups have none. */
        lectureNumber: lectureNumberSchema.nullable().optional().default(null),
        archivedAt: timestampSchema.nullable().optional().default(null),
        createdAt: timestampSchema,
        updatedAt: timestampSchema,
      }),
    )
    .max(5000),
  constants: z
    .array(
      z.object({
        id: z.string().uuid(),
        courseId: z.string().uuid(),
        key: z.string().regex(/^[A-Za-z][A-Za-z0-9_]{0,31}$/),
        name: z.string().min(1).max(120),
        symbol: z.string().min(1).max(32),
        value: z.number().finite(),
        unit: z.string().min(1).max(40),
        description: z.string().max(500).nullable(),
        createdAt: timestampSchema,
        updatedAt: timestampSchema,
      }),
    )
    .max(20_000)
    .default([]),
  files: z
    .array(
      z.object({
        id: z.string().uuid(),
        courseId: z.string().uuid(),
        pageId: z.string().uuid().nullable(),
        name: z.string().min(1).max(255),
        mime: z.string().min(1).max(255),
        size: z.number().int().nonnegative().max(MAX_FILE_SIZE),
        /** The lecture this upload is the original of; older backups have none. */
        lectureNumber: lectureNumberSchema.nullable().optional().default(null),
        entryPath: z.string().regex(/^files\/[0-9a-f-]{36}$/i),
        createdAt: timestampSchema,
      }),
    )
    .max(20_000),
  /** Past exams of the courses, with your own calculator for each problem; older backups have none. */
  pastExams: z
    .array(
      z.object({
        courseId: z.string().uuid(),
        title: z.string().min(1).max(200),
        takenOn: z.string().refine(isCalendarDate).nullable(),
        fileId: z.string().uuid().nullable(),
        createdAt: timestampSchema,
        problems: z
          .array(
            z.object({
              label: z.string().min(1).max(20),
              /** Older backups have no text. */
              question: z.string().max(MAX_PROBLEM_TEXT).default(''),
              answer: z.string().max(MAX_PROBLEM_TEXT).default(''),
              lectureNumber: lectureNumberSchema.nullable(),
              pageId: z.string().uuid().nullable(),
              calculatorId: z.string().uuid().nullable(),
            }),
          )
          .max(MAX_EXAM_PROBLEMS),
      }),
    )
    .max(5000)
    .default([]),
  /** Questions of the courses, which every member practises; older backups have none. */
  courseQuestions: z
    .array(
      z.object({
        pageId: z.string().uuid(),
        nodeId: z.string().max(100).nullable(),
        section: z.string().min(1).max(300),
        sectionHash: z.string().max(100).nullable(),
        question: z.string().min(1).max(1000),
        answer: z.string().min(1).max(3000),
        createdAt: timestampSchema,
      }),
    )
    .max(50_000)
    .default([]),
  /**
   * Your saved quiz questions on the backed-up pages, with your ratings and each rating attempt (personal: never in a
   * course pack); older backups have none. `courseQuestion` is the position in `courseQuestions` of the course
   * question it is your copy of.
   */
  savedQuestions: z
    .array(
      z.object({
        pageId: z.string().uuid(),
        nodeId: z.string().max(100).nullable(),
        section: z.string().min(1).max(300),
        sectionHash: z.string().max(100).nullable(),
        question: z.string().min(1).max(5000),
        answer: z.string().min(1).max(10_000),
        rating: z.enum(['got', 'missed']).nullable(),
        ratedAt: timestampSchema.nullable(),
        gotCount: z.number().int().nonnegative().max(10_000),
        confirmedAt: timestampSchema.nullable(),
        servedAt: timestampSchema.nullable(),
        courseQuestion: z.number().int().nonnegative().nullable(),
        createdAt: timestampSchema,
        attempts: z
          .array(z.object({ rating: z.enum(['got', 'missed']), createdAt: timestampSchema }))
          .max(5000)
          .default([]),
      }),
    )
    .max(100_000)
    .default([]),
  /**
   * Your checked calculator practice problems (personal: never in a course pack); older backups have none.
   * `calculatorId` is a calculator in this backup, or null when it was deleted.
   */
  practiceResults: z
    .array(
      z.object({
        courseId: z.string().uuid(),
        calculatorId: z.string().uuid().nullable(),
        lectureNumber: lectureNumberSchema.nullable(),
        correct: z.boolean(),
        createdAt: timestampSchema,
      }),
    )
    .max(200_000)
    .default([]),
  /** Your mock exams (personal: never in a course pack); older backups have none. */
  mockExams: z
    .array(
      z.object({
        courseId: z.string().uuid(),
        lectures: z.array(lectureNumberSchema).max(500).nullable(),
        minutes: z.number().int().positive().max(1000),
        questions: z
          .array(
            z.object({
              id: z.string().uuid(),
              pageId: z.string().uuid().nullable(),
              pageTitle: z.string().max(200).nullable(),
              nodeId: z.string().max(100).nullable(),
              section: z.string().max(300).nullable(),
              lectureNumber: lectureNumberSchema.nullable(),
              question: z.string().max(5000),
              pastExam: z.string().max(300).optional(),
              calculation: z
                .object({
                  calculatorId: z.string().uuid().nullable(),
                  name: z.string().max(200),
                  given: z
                    .array(z.object({ label: z.string().max(80), value: z.number(), unit: unitSchema }))
                    .max(30),
                  find: z.array(z.object({ label: z.string().max(80), unit: unitSchema })).max(30),
                  like: z.string().max(300).nullable(),
                })
                .nullable(),
              expected: z.string().max(100_000).nullable(),
              computed: z.array(z.string().max(500)).max(30).nullable(),
            }),
          )
          .max(100),
        answers: z.record(z.string().uuid(), z.string().max(MOCK_EXAM_ANSWER_MAX)),
        results: z.record(
          z.string().uuid(),
          z.object({
            grade: gradeSchema.nullable(),
            feedback: z.string().max(2000).nullable(),
            ungraded: z.enum(['source', 'answer']).optional(),
            override: gradeSchema.nullable().optional(),
          }),
        ),
        startedAt: timestampSchema,
        submittedAt: timestampSchema.nullable(),
        gradedAt: timestampSchema.nullable(),
      }),
    )
    .max(10_000)
    .default([]),
})
export const backupSchema = backupObjectSchema.superRefine((backup, ctx) => {
  const courseIds = new Set(backup.courses.map((course) => course.id))
  const originals = new Set<string>()
  backup.files.forEach((file, index) => {
    if (file.lectureNumber === null) return
    const key = `${file.courseId}:${file.lectureNumber}`
    if (originals.has(key))
      ctx.addIssue({
        code: 'custom',
        message: 'Two files are the original of the same lecture',
        path: ['files', index, 'lectureNumber'],
      })
    originals.add(key)
  })
  backup.pastExams.forEach((exam, index) => {
    if (!courseIds.has(exam.courseId))
      ctx.addIssue({
        code: 'custom',
        message: 'Past exam references a course not included in the backup',
        path: ['pastExams', index, 'courseId'],
      })
  })
  const pageIds = new Set(backup.pages.map((page) => page.id))
  backup.courseQuestions.forEach((question, index) => {
    if (!pageIds.has(question.pageId))
      ctx.addIssue({
        code: 'custom',
        message: 'Course question references a page not included in the backup',
        path: ['courseQuestions', index, 'pageId'],
      })
  })
  backup.savedQuestions.forEach((question, index) => {
    if (!pageIds.has(question.pageId))
      ctx.addIssue({
        code: 'custom',
        message: 'Saved question references a page not included in the backup',
        path: ['savedQuestions', index, 'pageId'],
      })
    if (question.courseQuestion !== null && question.courseQuestion >= backup.courseQuestions.length)
      ctx.addIssue({
        code: 'custom',
        message: 'Saved question references a course question not included in the backup',
        path: ['savedQuestions', index, 'courseQuestion'],
      })
  })
  const calculatorIds = new Set(backup.calculators.map((calculator) => calculator.id))
  backup.practiceResults.forEach((result, index) => {
    if (!courseIds.has(result.courseId))
      ctx.addIssue({
        code: 'custom',
        message: 'Practice result references a course not included in the backup',
        path: ['practiceResults', index, 'courseId'],
      })
    if (result.calculatorId !== null && !calculatorIds.has(result.calculatorId))
      ctx.addIssue({
        code: 'custom',
        message: 'Practice result references a calculator not included in the backup',
        path: ['practiceResults', index, 'calculatorId'],
      })
  })
  backup.mockExams.forEach((exam, index) => {
    if (!courseIds.has(exam.courseId))
      ctx.addIssue({
        code: 'custom',
        message: 'Mock exam references a course not included in the backup',
        path: ['mockExams', index, 'courseId'],
      })
  })
  if (backup.kind === 'course-pack' && backup.mockExams.length)
    ctx.addIssue({
      code: 'custom',
      message: 'A course pack cannot hold personal mock exams',
      path: ['mockExams'],
    })
  if (backup.kind === 'course-pack' && backup.practiceResults.length)
    ctx.addIssue({
      code: 'custom',
      message: 'A course pack cannot hold personal practice results',
      path: ['practiceResults'],
    })
  if (backup.kind === 'course-pack' && backup.savedQuestions.length)
    ctx.addIssue({
      code: 'custom',
      message: 'A course pack cannot hold personal saved questions',
      path: ['savedQuestions'],
    })
  const keysByCourse = new Set<string>()
  const builtInKeys = new Set(BUILT_IN_CONSTANTS.map((constant) => constant.key))
  backup.constants.forEach((constant, index) => {
    if (!courseIds.has(constant.courseId))
      ctx.addIssue({
        code: 'custom',
        message: 'Constant references a course not included in the backup',
        path: ['constants', index, 'courseId'],
      })
    const scopedKey = `${constant.courseId}:${constant.key}`
    if (keysByCourse.has(scopedKey))
      ctx.addIssue({
        code: 'custom',
        message: 'Duplicate constant key in a course',
        path: ['constants', index, 'key'],
      })
    keysByCourse.add(scopedKey)
    if (builtInKeys.has(constant.key))
      ctx.addIssue({
        code: 'custom',
        message: 'Constant key is reserved for a built-in constant',
        path: ['constants', index, 'key'],
      })
  })
})

export type BackupData = z.infer<typeof backupSchema>
