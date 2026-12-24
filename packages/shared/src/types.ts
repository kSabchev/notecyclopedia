import type { CalculatorSpec } from './calculator'
import type { CalculatorIssue } from './calculator-check'
import type { MockExamSummary } from './mock-exam'
import type { PageType } from './pages'
import type { WidgetAttrs } from './widget'

/** UI languages. */
export const LOCALES = ['en', 'bg'] as const
export type Locale = (typeof LOCALES)[number]
export type CourseRole = 'owner' | 'editor' | 'viewer'
export type FileStatus = 'uploaded' | 'processing' | 'indexed' | 'failed'
/** AI portal modes, in the order they are offered. */
export const AI_MODES = ['ask', 'tutor', 'check', 'summarize', 'solve', 'calculator'] as const
export type AiMode = (typeof AI_MODES)[number]

export interface Course {
  id: string
  name: string
  color: string
  description: string | null
  role: CourseRole
  createdAt: string
}

export interface PageSummary {
  id: string
  courseId: string
  title: string
  type: PageType
  lectureNumber: number | null
  tags: string[]
  updatedAt: string
  revision: number
}

/** TipTap / ProseMirror JSON document. */
export type DocJSON = { type: 'doc'; content?: unknown[]; mistakeNote?: { mistake: string; hint: string } }

export interface Page extends PageSummary {
  content: DocJSON
  aiVisible: boolean
  createdBy: string
  updatedBy: string
}

export interface PageRevision {
  id: string
  revision: number
  title: string
  message: string | null
  authorName: string
  createdAt: string
}

export interface FormulaVariable {
  symbol: string
  meaning: string
  unit?: string
}

export interface Formula {
  id: string
  pageId: string
  /** The formula block's id in its page; null for formulas saved before blocks had ids. */
  nodeId: string | null
  pageTitle: string
  courseId: string
  /** The lecture number of its page (for an example problem, the lecture it practises). */
  lectureNumber: number | null
  pageType: PageType
  label: string | null
  latex: string
  description: string | null
  pinned: boolean
}

export interface FileAsset {
  id: string
  courseId: string
  pageId: string | null
  name: string
  mime: string
  size: number
  status: FileStatus
  error: string | null
  /** Set when this upload is the original of a lecture of its course (one per lecture number). */
  lectureNumber: number | null
  createdAt: string
  /** The wiki articles made from this upload, among pages you can read (in the list of uploads only). */
  articles?: { id: string; title: string }[]
}

export interface Calculator {
  id: string
  courseId: string | null
  name: string
  spec: CalculatorSpec
  origin: 'manual' | 'ai'
  sourcePageId: string | null
  /** The lecture of its course it belongs to (course calculators only). */
  lectureNumber: number | null
  /** Set when archived. */
  archivedAt: string | null
  /** The calculator this one was duplicated from. */
  copiedFromId: string | null
  createdAt: string
  /** When its definition, course or lecture last changed (archiving does not count). */
  updatedAt: string
}

export interface CourseConstant {
  id: string
  courseId: string
  key: string
  name: string
  symbol: string
  value: number
  unit: string
  description: string | null
  createdAt: string
  updatedAt: string
}

export interface SearchHit {
  /** A term is a heading of a page: `id` is the page, `anchor` the heading. */
  kind: 'page' | 'term' | 'file' | 'calculator'
  id: string
  title: string
  snippet: string
  courseId: string | null
  anchor: string | null
}

/** A link to a page from another page, shown as "Referenced by" on the target. */
export interface PageReference {
  sourcePageId: string
  sourceTitle: string
  sourceType: PageType
  /** The heading on the target page it points to; null for the whole page. */
  targetNodeId: string | null
}

export interface AiCitation {
  sourceType: 'page' | 'file'
  sourceId: string
  title: string
}

/** A photo sent with a chat message, e.g. handwritten working to check. Downscaled by the browser. */
export interface AiAttachment {
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'
  /** Base64 without a data: prefix. */
  data: string
}

/** Tokens and estimated cost of one answer, summed over every Claude call it took. */
export interface AiUsage {
  /** The model that answered; several when one answer used more than one. */
  models: string[]
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  /** Null when the pricing of a model is unknown. */
  costUsd: number | null
}

export interface AiMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations: AiCitation[]
  /** Calculators made from the answer (several when it covers independent calculations). */
  calculators: CalculatorSpec[]
  /** Interactive blocks the AI showed in this answer, e.g. orbit diagrams and calculator runs. */
  widgets: WidgetAttrs[]
  attachments: AiAttachment[]
  usage: AiUsage | null
  createdAt: string
}

export interface AiThread {
  id: string
  title: string
  mode: AiMode
  updatedAt: string
}

/** Server-sent events emitted by POST /api/ai/chat */
export type AiStreamEvent =
  | { type: 'thread'; threadId: string }
  | { type: 'citations'; citations: AiCitation[] }
  | { type: 'text'; text: string }
  | { type: 'calculator'; spec: CalculatorSpec }
  | { type: 'widget'; widget: WidgetAttrs }
  /**
   * What Claude is doing before more text arrives: a tool it called (`find_calculators`, `run_calculator` with the
   * calculator's `name`, `show_orbit`), or `calculators` while Build calculator makes them.
   */
  | { type: 'activity'; tool: string; name?: string }
  | { type: 'usage'; usage: AiUsage }
  | { type: 'error'; message: string }
  | { type: 'done'; messageId: string }

/** Claude's check of a calculator's formulas, theory and explanations, with an optional corrected version. */
export interface CalculatorReview {
  findings: {
    severity: 'error' | 'warning' | 'note'
    /** The input or output concerned, if any. */
    key: string | null
    message: string
  }[]
  /** The corrected calculator; null when nothing needs to change. */
  revised: CalculatorSpec | null
  /** Automatic checks of the corrected calculator (what would still need attention). */
  revisedChecks: CalculatorIssue[]
  usage: AiUsage | null
}

/** An expansion of a daily question, made on request. */
export type DailyExpansionKind = 'story' | 'advanced'

/** A day's study question about one topic of a course, with its answer and optional expansions. */
export interface DailyQuestion {
  id: string
  /** The user's local date, YYYY-MM-DD. */
  day: string
  courseId: string
  /** The page it is about; null when that page was deleted. */
  pageId: string | null
  pageTitle: string
  /** The heading (term) it is about, if any. */
  nodeId: string | null
  topic: string
  question: string
  /** Markdown with LaTeX. */
  answer: string
  /** What the answer adds beyond the notes; null when it stays within them. */
  beyondNotes: string | null
  expansions: {
    story?: string
    advanced?: { question: string; answer: string }
  }
  usage: AiUsage | null
  createdAt: string
  /** Its copy in the question bank, to mark *Got it* or *Not yet*; null when its page was deleted. */
  questionId: string | null
  rating: QuizRating | null
}

/** "Where was I" on the home page: what you read and asked recently, from your own activity (no AI). */
export interface WhereWasI {
  /** Pages you opened, most recent first. */
  viewed: { id: string; title: string; courseId: string; type: PageType; visitedAt: string }[]
  /** Your latest AI sessions; tutor sessions are the ones you can pick up. */
  threads: { id: string; title: string; mode: AiMode; updatedAt: string }[]
  /** Pages your recent questions were answered from, most asked first. */
  topics: { pageId: string; title: string; courseId: string; questions: number; lastAskedAt: string }[]
}

/** One thing to do on a day of a revision plan. */
export interface ExamPlanItem {
  id: string
  /** The page to revise; null for a free task (e.g. a mock exam), or when the page was deleted. */
  pageId: string | null
  /** Kept so the plan still names a deleted page. */
  pageTitle: string | null
  /** What to do, e.g. "Rework the Hohmann examples". */
  focus: string
  done: boolean
  /** The lecture of the plan's course it is about; when absent, the linked page's lecture. */
  lectureNumber?: number | null
  /** Your calculators to use for it (personal: not kept when the plan is shared or exported). */
  calculatorIds?: string[]
}

/** One study day of a revision plan. */
export interface ExamPlanDay {
  /** YYYY-MM-DD. */
  date: string
  items: ExamPlanItem[]
}

/** How well the student knows a page before revising, given when a plan is made. */
export type Confidence = 'know' | 'shaky' | 'new'

/** A revision plan for an exam: one entry per study day, editable after it is made. */
export interface ExamPlan {
  id: string
  courseId: string
  title: string
  /** YYYY-MM-DD. */
  examDate: string
  /** Weekdays to study on, 0 = Sunday … 6 = Saturday; catching up and moving tasks keep to them. */
  studyWeekdays: number[]
  /** False when paused: kept, but left out of today's revision and of the duplicate warning. */
  active: boolean
  /** The time a study day has, to weigh each day's tasks against; null for plans made before it was kept. */
  minutesPerDay: number | null
  days: ExamPlanDay[]
  usage: AiUsage | null
  createdAt: string
  updatedAt: string
}

/** A copy of a plan another course member sent you, waiting to be accepted or declined. */
export interface PlanShare {
  id: string
  fromName: string
  courseId: string
  title: string
  examDate: string
  /** Number of tasks in the copy. */
  tasks: number
  createdAt: string
}

/** Today's tasks of a plan whose exam is ahead, for the home page. */
export interface TodaysRevision {
  planId: string
  title: string
  examDate: string
  items: ExamPlanItem[]
  /** Unfinished tasks from earlier days. */
  overdue: number
}

export const TOKEN_SCOPES = ['read', 'write'] as const
export type TokenScope = (typeof TOKEN_SCOPES)[number]

/** A personal access token, as listed: the token itself is shown only once, when it is made. */
export interface ApiToken {
  id: string
  name: string
  /** Its first characters, e.g. "nc_Ab3x". */
  start: string
  /** What it may do: `read` can only read; `write` can also add to pages, save calculators and tick off tasks. */
  scope: TokenScope
  createdAt: string
  lastUsedAt: string | null
}

/** Two or three questions to check an explanation was understood, made only on request. */
export interface QuickCheck {
  questions: { question: string; answer: string }[]
  usage: AiUsage | null
}

/** How a saved quiz question went: `got` comes back after a while, `missed` comes back first. */
export type QuizRating = 'got' | 'missed'

/** A saved question of a lecture quiz, about one section of one of the lecture's pages. */
export interface QuizQuestion {
  id: string
  pageId: string
  pageTitle: string
  /** The page's lecture (it can be renumbered after the question was made). */
  lectureNumber: number | null
  /** The heading the question is about; null for the whole page. */
  nodeId: string | null
  /** The heading's text, or the page title. */
  section: string
  question: string
  answer: string
  rating: QuizRating | null
  /** The section's text has changed since the question was made, so its answer may be out of date. */
  notesChanged: boolean
  /** A daily question, kept in the bank to practise like the lecture-quiz ones. */
  daily: boolean
  /** Your copy of a question of the course (its editors keep it); your rating stays yours. */
  courseQuestionId: string | null
  createdAt: string
}

/** A lecture quiz: saved questions to practise, or new ones (with what they cost). */
export interface LectureQuiz {
  questions: QuizQuestion[]
  /** True when the questions were saved ones and cost nothing. */
  fromBank: boolean
  usage: AiUsage | null
}

/** Which saved questions to list: marked "Not yet", not marked, marked "Got it", or all. */
export const QUIZ_FILTERS = ['missed', 'unrated', 'got', 'all'] as const
export type QuizFilter = (typeof QUIZ_FILTERS)[number]

/**
 * Why a lecture is suggested today, in order of priority: questions missed on two or more attempts, marked
 * *Not yet*, known but due again, saved and never tried, a lecture with an exam ahead and no questions yet, or (with
 * nothing rated at all) a place to start.
 */
export type StudyPickKind = 'recurring' | 'practice' | 'missed' | 'due' | 'unrated' | 'unpractised' | 'start'

/** One of today's suggestions: a lecture to work on and why. Chosen without AI, the same for the same data. */
export interface StudyPick {
  kind: StudyPickKind
  courseId: string
  courseName: string
  /** Null for pages without a lecture number. */
  lectureNumber: number | null
  /** The lecture's first page, to open when its original is not uploaded. */
  pageId: string | null
  /** The questions the reason counts, or for `practice` the wrong practice answers (0 for `unpractised` and `start`). */
  count: number
  /** The nearest exam of an active plan for the course, YYYY-MM-DD. */
  examDate: string | null
}

/** How a lecture stands in your practice, within one course (ADR-007). */
export interface LectureProgress {
  /** Null for pages without a lecture number. */
  lectureNumber: number | null
  notYet: number
  gotIt: number
  notRated: number
  /** Marked *Not yet* now and on two or more attempts. */
  recurring: number
  /**
   * The share of *Got it* among attempts in the last 14 days against the 14 days before: `up` or `down` by 15 points
   * or more, else `steady`; null with fewer than 3 attempts in either window.
   */
  trend: 'up' | 'down' | 'steady' | null
  /** Calculator practice problems checked in the last 14 days, and how many of them were right. */
  practiceTried: number
  practiceRight: number
}

/** A question you keep missing, to go back to. */
export interface RecurringMistake {
  id: string
  question: string
  pageId: string
  pageTitle: string
  nodeId: string | null
  lectureNumber: number | null
  /** *Not yet* attempts in this course. */
  misses: number
}

/** Your progress in one course: by lecture, the questions you keep missing, and lectures not practised yet. */
export interface CourseProgress {
  lectures: LectureProgress[]
  recurring: RecurringMistake[]
  /** Lectures with pages but no saved questions and no checked practice problems. */
  neverPractised: number[]
  /** Your latest submitted mock exams, newest first; apart from the ratings above. */
  mockExams: MockExamSummary[]
}

/** Whether a checked practice problem was kept: not for an untagged calculator or a course you have left. */
export interface PracticeResultRecorded {
  recorded: boolean
}

/** A lecture's saved quiz questions, for its card. */
export interface QuizStats {
  courseId: string
  lectureNumber: number
  saved: number
  /** Marked "Not yet". */
  toRevisit: number
}
