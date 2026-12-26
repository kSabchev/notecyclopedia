import type { CalculatorSpec } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import {
  AI_MODES,
  type AiAttachment,
  type AiCitation,
  type AiUsage,
  type DailyQuestion,
  type ExamPlan,
  type MockExamQuestion,
  type MockExamResult,
  PAGE_TYPES,
  type QuickCheck,
  TOKEN_SCOPES,
  type WidgetAttrs,
} from '@nc/shared'
import { DEFAULT_TIME_ZONE, type PlanFile } from '@nc/study'
import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from 'drizzle-orm/pg-core'

// ---------- Better Auth core tables ----------

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  locale: text('locale').notNull().default('bg'),
  /** IANA time zone that defines the user's "day" for daily topics and quizzes. */
  timezone: text('timezone').notNull().default(DEFAULT_TIME_ZONE),
  /** When a backup download last finished, for the reminder on the Backup page. */
  lastBackupAt: timestamp('last_backup_at'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const session = pgTable('session', {
  id: text('id').primaryKey(),
  expiresAt: timestamp('expires_at').notNull(),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
})

export const account = pgTable('account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at'),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const verification = pgTable('verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

// ---------- Workbook ----------

/** A course is the unit of sharing: classmates are invited as members. */
export const courses = pgTable('courses', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  color: text('color').notNull().default('#1F3FBF'),
  description: text('description'),
  createdBy: text('created_by')
    .notNull()
    .references(() => user.id),
  createdAt: timestamp('created_at').notNull().defaultNow(),
})

export const courseMembers = pgTable(
  'course_members',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['owner', 'editor', 'viewer'] }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.userId] })],
)

export const pages = pgTable(
  'pages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    type: text('type', { enum: PAGE_TYPES }).notNull().default('note'),
    lectureNumber: integer('lecture_number'),
    sortOrder: integer('sort_order').notNull().default(0),
    tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
    content: jsonb('content').$type<DocJSON>().notNull(),
    contentText: text('content_text').notNull().default(''),
    aiVisible: boolean('ai_visible').notNull().default(true),
    /** The upload this page was drafted from (Create wiki article), so the upload shows it has an article. */
    sourceFileId: uuid('source_file_id').references((): AnyPgColumn => files.id, { onDelete: 'set null' }),
    revision: integer('revision').notNull().default(1),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    updatedBy: text('updated_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('pages_course_idx').on(t.courseId),
    index('pages_source_file_idx').on(t.sourceFileId),
    // Full-text search uses the column `search_vector`, which exists only in the database (migration 0014):
    // to_tsvector('simple', title || ' ' || content_text), generated and stored, with a GIN index. It is left
    // out of this schema so page queries never fetch or return it. 'simple' works for Bulgarian and English
    // (no stemming, no stop words).
  ],
)

export const pageRevisions = pgTable(
  'page_revisions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    revision: integer('revision').notNull(),
    title: text('title').notNull(),
    content: jsonb('content').$type<DocJSON>().notNull(),
    message: text('message'),
    authorId: text('author_id')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [uniqueIndex('page_revisions_page_rev_idx').on(t.pageId, t.revision)],
)

/** Formula blocks extracted from pages on save — powers the formula index and "pinned formulas". */
export const formulas = pgTable(
  'formulas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    /** The formula block's `id` attribute in the page document; rows are upserted by it, so `id` stays stable. */
    nodeId: text('node_id'),
    position: integer('position').notNull(),
    label: text('label'),
    latex: text('latex').notNull(),
    description: text('description'),
    /** The page's own "pinned" flag, from before pins were per user (see formulaPins); no longer shown. */
    pinned: boolean('pinned').notNull().default(false),
  },
  (t) => [
    index('formulas_page_idx').on(t.pageId),
    uniqueIndex('formulas_page_node_idx').on(t.pageId, t.nodeId),
  ],
)

/** Headings of pages: terms that can be searched and referenced. Upserted by the heading's `id` attribute. */
export const terms = pgTable(
  'terms',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    nodeId: text('node_id').notNull(),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    level: integer('level').notNull(),
  },
  (t) => [
    uniqueIndex('terms_page_node_idx').on(t.pageId, t.nodeId),
    index('terms_fts_idx').using('gin', sql`to_tsvector('simple', ${t.text})`),
  ],
)

/** In-app links between pages: from a page to another page, or to a term (heading) on it. */
export const pageReferences = pgTable(
  'page_references',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourcePageId: uuid('source_page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    targetPageId: uuid('target_page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    /** The heading id on the target page; null for a link to the whole page. */
    targetNodeId: text('target_node_id'),
  },
  (t) => [
    index('page_references_source_idx').on(t.sourcePageId),
    index('page_references_target_idx').on(t.targetPageId),
  ],
)

export const files = pgTable(
  'files',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id').references(() => pages.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    mime: text('mime').notNull(),
    size: integer('size').notNull(),
    storageKey: text('storage_key').notNull(),
    status: text('status', { enum: ['uploaded', 'processing', 'indexed', 'failed'] })
      .notNull()
      .default('uploaded'),
    error: text('error'),
    text: text('text'),
    /** Set when this upload is the original of lecture N of its course; pages with that number are its parts. */
    lectureNumber: integer('lecture_number'),
    uploadedBy: text('uploaded_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('files_course_idx').on(t.courseId),
    index('files_page_idx').on(t.pageId),
    // One original per lecture of a course.
    uniqueIndex('files_course_lecture_idx').on(t.courseId, t.lectureNumber),
  ],
)

export const calculators = pgTable('calculators', {
  id: uuid('id').primaryKey().defaultRandom(),
  /**
   * The course it is tagged with, for sorting and its lectures; null = untagged. Calculators are personal: only
   * the owner sees them, whatever the tag. Deleting the course clears the tag.
   */
  courseId: uuid('course_id').references(() => courses.id, { onDelete: 'set null' }),
  ownerId: text('owner_id')
    .notNull()
    .references(() => user.id),
  name: text('name').notNull(),
  spec: jsonb('spec').$type<CalculatorSpec>().notNull(),
  origin: text('origin', { enum: ['manual', 'ai'] })
    .notNull()
    .default('manual'),
  sourcePageId: uuid('source_page_id').references(() => pages.id, { onDelete: 'set null' }),
  /** The lecture of its course this calculator belongs to; only a course calculator has one. */
  lectureNumber: integer('lecture_number'),
  /** Set when archived: hidden from the list, the calculator picker and the tutor, still shown where embedded. */
  archivedAt: timestamp('archived_at'),
  /** The calculator this one was duplicated from, to rework without touching the original. */
  copiedFromId: uuid('copied_from_id').references((): AnyPgColumn => calculators.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const courseConstants = pgTable(
  'course_constants',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    name: text('name').notNull(),
    symbol: text('symbol').notNull(),
    value: doublePrecision('value').notNull(),
    unit: text('unit').notNull(),
    description: text('description'),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('course_constants_course_key_idx').on(t.courseId, t.key),
    index('course_constants_course_idx').on(t.courseId),
  ],
)

/** Text chunks of pages and files for retrieval. `embedding` stays null until an embedding key is configured. */
export const chunks = pgTable(
  'chunks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceType: text('source_type', { enum: ['page', 'file'] }).notNull(),
    sourceId: uuid('source_id').notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    text: text('text').notNull(),
    embedding: vector('embedding', { dimensions: 1024 }),
  },
  (t) => [
    index('chunks_source_idx').on(t.sourceType, t.sourceId),
    index('chunks_fts_idx').using('gin', sql`to_tsvector('simple', ${t.text})`),
    index('chunks_embedding_idx').using('hnsw', t.embedding.op('vector_cosine_ops')),
  ],
)

export const aiThreads = pgTable('ai_threads', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  mode: text('mode', { enum: AI_MODES }).notNull(),
  createdAt: timestamp('created_at').notNull().defaultNow(),
  updatedAt: timestamp('updated_at').notNull().defaultNow(),
})

export const aiMessages = pgTable(
  'ai_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    threadId: uuid('thread_id')
      .notNull()
      .references(() => aiThreads.id, { onDelete: 'cascade' }),
    role: text('role', { enum: ['user', 'assistant'] }).notNull(),
    content: text('content').notNull(),
    citations: jsonb('citations').$type<AiCitation[]>().notNull().default([]),
    /** Calculators made from the answer, by Build calculator or on request. */
    calculators: jsonb('calculators').$type<CalculatorSpec[]>().notNull().default([]),
    /** Interactive blocks shown with the answer (e.g. orbit diagrams from the show_orbit tool). */
    widgets: jsonb('widgets').$type<WidgetAttrs[]>().notNull().default([]),
    /** Photos sent with a user message. */
    attachments: jsonb('attachments').$type<AiAttachment[]>().notNull().default([]),
    /** Tokens and estimated cost of an assistant message. */
    usage: jsonb('usage').$type<AiUsage>(),
    /** Questions to check the answer was understood, made on request and kept. */
    quickCheck: jsonb('quick_check').$type<QuickCheck>(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('ai_messages_thread_idx').on(t.threadId)],
)

/**
 * Study questions about topics of a user's courses: the first of a local day is "today's question", and more
 * can be made on demand.
 */
/**
 * Formulas each user pinned to their home page. Pins are personal (not part of the page), keyed by the formula
 * block's id in its page, so a pin survives edits of the page and goes when the formula or page is removed.
 */
export const formulaPins = pgTable(
  'formula_pins',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    nodeId: text('node_id').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.pageId, t.nodeId] })],
)

/** Headings a user starred as key concepts, shown first in the course overview. Personal, like formula pins. */
export const conceptStars = pgTable(
  'concept_stars',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    /** The heading's id. */
    nodeId: text('node_id').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.pageId, t.nodeId] })],
)

/**
 * Personal access tokens, for programs that use the API as you, such as the MCP server (apps/mcp). Only a hash is
 * kept; the token is shown once, when it is made. A `read` token can only read (GET requests); a `write` token can also
 * make the few changes listed in `requireUser` (add to a page, create a page, save a calculator, tick off a plan task).
 */
export const apiTokens = pgTable(
  'api_tokens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    /** SHA-256 of the token, hex. */
    tokenHash: text('token_hash').notNull(),
    /** The token's first characters, to tell tokens apart in the list. */
    start: text('start').notNull(),
    scope: text('scope', { enum: TOKEN_SCOPES }).notNull().default('read'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    lastUsedAt: timestamp('last_used_at'),
  },
  (t) => [uniqueIndex('api_tokens_hash_idx').on(t.tokenHash), index('api_tokens_user_idx').on(t.userId)],
)

/**
 * AI summaries in the course overview, of the course or of a lecture. Shared by the course's members; made on request
 * and kept until asked for again. `fingerprint` hashes the text it was made from, so a change to the pages shows it as
 * outdated.
 */
export const overviewSummaries = pgTable(
  'overview_summaries',
  {
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    /** `summaryKey`: 'course', 'lecture:3' or 'lecture:other'. */
    key: text('key').notNull(),
    gist: text('gist').notNull(),
    points: jsonb('points').$type<string[]>().notNull(),
    fingerprint: text('fingerprint').notNull(),
    usage: jsonb('usage').$type<AiUsage>(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.courseId, t.key] })],
)

/** Links a user added to their Useful links page (the built-in ones live in the web app). */
export const userLinks = pgTable(
  'user_links',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    url: text('url').notNull(),
    note: text('note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('user_links_user_idx').on(t.userId)],
)

/** When each user last opened each page, for "Where was I" on the home page. */
export const pageVisits = pgTable(
  'page_visits',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    visitedAt: timestamp('visited_at').notNull().defaultNow(),
    /** The heading the user was last reading under (a heading block's stable `id`), to continue there. */
    headingId: text('heading_id'),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.pageId] }),
    index('page_visits_user_visited_idx').on(t.userId, t.visitedAt),
  ],
)

/** A revision plan for an exam, proposed by Claude in one call and then edited by the user. */
export const examPlans = pgTable(
  'exam_plans',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** YYYY-MM-DD. */
    examDate: text('exam_date').notNull(),
    /** Weekdays to study on, 0 = Sunday … 6 = Saturday. */
    studyWeekdays: jsonb('study_weekdays').$type<number[]>().notNull().default([0, 1, 2, 3, 4, 5, 6]),
    /** False when paused: kept, but left out of today's revision and of the duplicate warning. */
    active: boolean('active').notNull().default(true),
    /** The time a study day has, to weigh each day's tasks against; null for plans made before it was kept. */
    minutesPerDay: integer('minutes_per_day'),
    /** The pages chosen as the exam's scope; null for the whole course, and for plans made before it was kept. */
    scopePageIds: jsonb('scope_page_ids').$type<string[]>(),
    days: jsonb('days').$type<ExamPlan['days']>().notNull().default([]),
    usage: jsonb('usage').$type<AiUsage>(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('exam_plans_user_idx').on(t.userId)],
)

/**
 * A copy of a plan sent to another member of its course, waiting until they accept it (it becomes their own plan)
 * or decline it. The copy is taken when it is sent, so later edits by the sender do not change it.
 */
export const planShares = pgTable(
  'plan_shares',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    fromUserId: text('from_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    toUserId: text('to_user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    plan: jsonb('plan').$type<PlanFile>().notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('plan_shares_to_idx').on(t.toUserId)],
)

/**
 * A past exam of a course, kept as course content: what it was, when, and the upload it is in. Its problems say
 * which lecture each drew on, so the course can show which lectures exams favour (no AI).
 */
export const pastExams = pgTable(
  'past_exams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    /** YYYY-MM-DD, when known. */
    takenOn: text('taken_on'),
    /** The upload with the exam's text, if there is one. */
    fileId: uuid('file_id').references(() => files.id, { onDelete: 'set null' }),
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('past_exams_course_idx').on(t.courseId)],
)

export const pastExamProblems = pgTable(
  'past_exam_problems',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    examId: uuid('exam_id')
      .notNull()
      .references(() => pastExams.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    /** As numbered on the exam: "1", "2b". */
    label: text('label').notNull(),
    /** The problem as it was asked, in Markdown; empty until an editor adds it. */
    question: text('question').notNull().default(''),
    /** Its solution or result, for grading a mock exam; empty when there is none. */
    answer: text('answer').notNull().default(''),
    /** The lecture it drew on; null until tagged. */
    lectureNumber: integer('lecture_number'),
    /** An example problem (or other page) of the course that solves one like it. */
    pageId: uuid('page_id').references(() => pages.id, { onDelete: 'set null' }),
  },
  (t) => [index('past_exam_problems_exam_idx').on(t.examId)],
)

/** The calculator a student uses for a past exam problem: calculators are personal, so each links their own. */
export const pastExamCalculators = pgTable(
  'past_exam_calculators',
  {
    problemId: uuid('problem_id')
      .notNull()
      .references(() => pastExamProblems.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    calculatorId: uuid('calculator_id')
      .notNull()
      .references(() => calculators.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.problemId, t.userId] })],
)

/**
 * Saved questions of lecture quizzes, personal like daily questions. Each is about a section of a page; its course
 * and lecture are the page's, so it follows the page when it moves, and goes when the page is deleted.
 */
export const quizQuestions = pgTable(
  'quiz_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    /** The heading the question is about; null for the whole page. */
    nodeId: text('node_id'),
    /** The heading's text (or the page title) when the question was made. */
    section: text('section').notNull(),
    /** A fingerprint of the section's text when the question was made, to tell when the notes changed since. */
    sectionHash: text('section_hash'),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    rating: text('rating', { enum: ['got', 'missed'] }),
    ratedAt: timestamp('rated_at'),
    /** How many times in a row it was marked "Got it", each after being shown again; it rests longer each time. */
    gotCount: integer('got_count').notNull().default(0),
    /** When `gotCount` last went up, so marking it again in the same round does not count twice. */
    confirmedAt: timestamp('confirmed_at'),
    /** When it was last shown in a quiz. */
    servedAt: timestamp('served_at'),
    /** Set when it is a daily question, kept in the bank to practise like the others. */
    dailyQuestionId: uuid('daily_question_id').references((): AnyPgColumn => dailyQuestions.id, {
      onDelete: 'cascade',
    }),
    /**
     * Set when it is your copy of a question of the course, so your rating stays yours. When the course question is
     * removed, your copy stays as your own question.
     */
    courseQuestionId: uuid('course_question_id').references((): AnyPgColumn => courseQuestions.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('quiz_questions_user_page_idx').on(t.userId, t.pageId),
    uniqueIndex('quiz_questions_daily_idx').on(t.dailyQuestionId),
    uniqueIndex('quiz_questions_user_course_question_idx').on(t.userId, t.courseQuestionId),
  ],
)

/**
 * Each confirmed "Got it" or "Not yet" on a saved question, so progress can show what keeps being missed (ADR-007).
 * Personal; kept per course: `courseId` is the question's course when it was rated. Changing your mind in the same
 * round (the same day, since the question was last shown) replaces the row; clearing the rating removes it.
 */
export const quizAttempts = pgTable(
  'quiz_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    questionId: uuid('question_id')
      .notNull()
      .references(() => quizQuestions.id, { onDelete: 'cascade' }),
    rating: text('rating', { enum: ['got', 'missed'] }).notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('quiz_attempts_user_course_idx').on(t.userId, t.courseId),
    index('quiz_attempts_question_idx').on(t.questionId, t.createdAt),
  ],
)

/**
 * One checked calculator practice problem (ADR-007 addendum): right or wrong, with the course and lecture the
 * calculator was tagged with then. Personal, like attempts; kept when the calculator is deleted.
 */
export const practiceResults = pgTable(
  'practice_results',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    calculatorId: uuid('calculator_id').references(() => calculators.id, { onDelete: 'set null' }),
    lectureNumber: integer('lecture_number'),
    correct: boolean('correct').notNull(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('practice_results_user_course_idx').on(t.userId, t.courseId, t.createdAt)],
)

/**
 * A timed mock exam (ADR-008), personal: its questions as they were when it started, the answers typed so far, and
 * the grades after it was submitted. Apart from quiz ratings and attempts, which it never changes.
 */
export const mockExams = pgTable(
  'mock_exams',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    /** The lectures chosen; null for the whole course. */
    lectures: jsonb('lectures').$type<number[]>(),
    minutes: integer('minutes').notNull(),
    questions: jsonb('questions').$type<MockExamQuestion[]>().notNull(),
    /** By question id; merged one at a time, so two saves at once keep both. */
    answers: jsonb('answers').$type<Record<string, string>>().notNull().default({}),
    results: jsonb('results').$type<Record<string, MockExamResult>>().notNull().default({}),
    usage: jsonb('usage').$type<AiUsage>(),
    startedAt: timestamp('started_at').notNull().defaultNow(),
    submittedAt: timestamp('submitted_at'),
    /** Set while a grading request runs, so a second click does not pay for another. */
    gradingAt: timestamp('grading_at'),
    gradedAt: timestamp('graded_at'),
  },
  (t) => [index('mock_exams_user_course_idx').on(t.userId, t.courseId, t.startedAt)],
)

/**
 * A question of the course, kept by its editors (shared from their own bank, or written), that every member
 * practises at no AI cost. Each member practises their own copy in `quiz_questions`. It belongs to a section of a
 * page, so it follows the page to another course and goes when the page is deleted.
 */
export const courseQuestions = pgTable(
  'course_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    nodeId: text('node_id'),
    section: text('section').notNull(),
    sectionHash: text('section_hash'),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').notNull().defaultNow(),
    updatedAt: timestamp('updated_at').notNull().defaultNow(),
  },
  (t) => [index('course_questions_page_idx').on(t.pageId)],
)

export const dailyQuestions = pgTable(
  'daily_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    /** The user's local date, YYYY-MM-DD. */
    day: text('day').notNull(),
    courseId: uuid('course_id')
      .notNull()
      .references(() => courses.id, { onDelete: 'cascade' }),
    pageId: uuid('page_id').references(() => pages.id, { onDelete: 'set null' }),
    /** Kept so the archive still names the page after it is deleted. */
    pageTitle: text('page_title').notNull(),
    /** The heading (term) the question is about, if any. */
    nodeId: text('node_id'),
    topic: text('topic').notNull(),
    question: text('question').notNull(),
    answer: text('answer').notNull(),
    beyondNotes: text('beyond_notes'),
    expansions: jsonb('expansions').$type<DailyQuestion['expansions']>().notNull().default({}),
    usage: jsonb('usage').$type<AiUsage>(),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('daily_questions_user_day_idx').on(t.userId, t.day)],
)

export const claudeApiCalls = pgTable(
  'claude_api_calls',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
    operation: text('operation').notNull(),
    model: text('model').notNull(),
    request: jsonb('request').$type<Record<string, unknown>>().notNull(),
    status: text('status', { enum: ['succeeded', 'failed'] }).notNull(),
    inputTokens: integer('input_tokens'),
    outputTokens: integer('output_tokens'),
    cacheReadTokens: integer('cache_read_tokens'),
    cacheWriteTokens: integer('cache_write_tokens'),
    estimatedCostUsd: numeric('estimated_cost_usd', { precision: 14, scale: 8 }),
    error: text('error'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('claude_api_calls_created_idx').on(t.createdAt),
    // Covers per-user lookups and the daily budget check (user + time window).
    index('claude_api_calls_user_created_idx').on(t.userId, t.createdAt),
  ],
)

/**
 * How often each feature is used, counted per day for everyone together (no user, page or course), so choices about
 * the app rest on data. See services/feature-usage.ts.
 */
export const featureUsage = pgTable(
  'feature_usage',
  {
    /** UTC, YYYY-MM-DD. */
    day: text('day').notNull(),
    /** An action such as `mock-exam`, or a screen such as `/lectures`. */
    feature: text('feature').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.day, t.feature] })],
)
