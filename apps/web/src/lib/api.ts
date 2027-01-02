import type { CalculatorSpec } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import type {
  AiAttachment,
  AiMessage,
  AiStreamEvent,
  AiThread,
  AiUsage,
  ApiToken,
  Calculator,
  CalculatorReview,
  Confidence,
  Course,
  CourseConstant,
  CourseOverviewData,
  CourseProgress,
  CourseRole,
  DailyExpansionKind,
  DailyQuestion,
  ExamPlan,
  FeatureUsage,
  FileAsset,
  Formula,
  LectureQuiz,
  Locale,
  MockExam,
  MockExamGrade,
  MockExamOptions,
  MockExamSummary,
  OverviewSummary,
  Page,
  PageReference,
  PageRevision,
  PageSummary,
  PageType,
  PlanShare,
  PracticeResultRecorded,
  QuickCheck,
  QuizFilter,
  QuizQuestion,
  QuizRating,
  QuizStats,
  ReadingPlace,
  SearchHit,
  StudyPick,
  SummaryScope,
  TodaysRevision,
  TokenScope,
  WhereWasI,
} from '@nc/shared'
import type { PastExam, PastExamInput, PastExamsOfCourse, PlanReviewData } from '@nc/study'
import i18n from '../i18n'
import { isNetworkFailure, reportReachable } from './connection'

/** The interface language, sent with AI requests as the fallback language for short notes. */
/** A link you added to the Useful links page. */
export interface UserLink {
  id: string
  title: string
  url: string
  note: string | null
}

const uiLocale = (): Locale => (i18n.language?.startsWith('bg') ? 'bg' : 'en')

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

/** fetch, reporting whether the server could be reached (see lib/connection.ts). */
async function apiFetch(input: string, init: RequestInit): Promise<Response> {
  try {
    const res = await fetch(input, init)
    reportReachable(true)
    return res
  } catch (e) {
    if (isNetworkFailure(e)) reportReachable(false)
    throw e
  }
}

async function request<T>(method: string, url: string, body?: unknown, keepalive = false): Promise<T> {
  const isForm = body instanceof FormData
  const res = await apiFetch(`/api${url}`, {
    method,
    // Lets a last save finish while the tab closes.
    keepalive,
    credentials: 'include',
    headers: body && !isForm ? { 'content-type': 'application/json' } : undefined,
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(res.status, (data as { error?: string }).error ?? res.statusText)
  return data as T
}

const get = <T>(url: string) => request<T>('GET', url)
const qs = (o: Record<string, string | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v) p.set(k, v)
  const s = p.toString()
  return s ? `?${s}` : ''
}

export interface PageInput {
  title: string
  type: PageType
  lectureNumber: number | null
  tags: string[]
  content: DocJSON
  aiVisible: boolean
}

export interface BackupSummary {
  /** A course pack, or a whole backup; older servers do not say. */
  kind?: 'backup' | 'course-pack'
  courseNames?: string[]
  courses: number
  pages: number
  revisions: number
  calculators: number
  constants: number
  files: number
  /** Older servers do not count them. */
  pastExams?: number
  courseQuestions?: number
  savedQuestions?: number
  practiceResults?: number
  mockExams?: number
  createdAt: string
}

export interface BackupImportResult {
  courses: number
  pages: number
  calculators: number
  constants: number
  files: number
  /** Older servers do not count them. */
  pastExams?: number
  courseQuestions?: number
  savedQuestions?: number
  practiceResults?: number
  mockExams?: number
  warnings: string[]
}

/**
 * An AI result the server keeps for a while (15 minutes): asking the same again returns it, with when it was made.
 * Ask with `fresh` to make a new one.
 */
export type Kept<T> = T & { rememberedAt?: string | null }
const freshQuery = (fresh?: boolean) => (fresh ? '?fresh=1' : '')

export interface ArticleDraft {
  title: string
  tags: string[]
  content: DocJSON
}

/**
 * Drafting an upload: in one request (`parts` 1) or in several, at about `estimateUsd` in all. For a PDF, its
 * `pageCount`, and `pages` chosen as short ranges ("20–35, 37–42"; null for all).
 */
export interface ArticlePlan {
  parts: number
  chars: number
  maxParts: number
  estimateUsd: number
  pageCount: number | null
  pages: string | null
}

export interface PageReview {
  page: Page
  review: {
    findings: string[]
    /** The whole page: with only the reviewed sections changed when `sections` is set. */
    content: DocJSON
    /** The sections reviewed (null: the whole page). */
    sections: { id: string; title: string }[] | null
  }
}

export interface ClaudeApiCall {
  id: string
  userEmail: string | null
  operation: string
  model: string
  request: Record<string, unknown>
  status: 'succeeded' | 'failed'
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  estimatedCostUsd: string | null
  error: string | null
  createdAt: string
}

export interface ClaudeApiCallsPage {
  calls: ClaudeApiCall[]
  hasMore: boolean
}

export const api = {
  courses: {
    list: () => get<Course[]>('/courses'),
    reorder: (courseIds: string[]) => request<void>('PUT', '/courses/order', { courseIds }),
    create: (b: { name: string; color?: string; description?: string }) =>
      request<Course>('POST', '/courses', b),
    members: (id: string) =>
      get<{ userId: string; name: string; email: string; role: CourseRole }[]>(`/courses/${id}/members`),
    constants: (id: string) => get<CourseConstant[]>(`/courses/${id}/constants`),
    createConstant: (id: string, body: Omit<CourseConstant, 'id' | 'courseId' | 'createdAt' | 'updatedAt'>) =>
      request<CourseConstant>('POST', `/courses/${id}/constants`, body),
    updateConstant: (
      id: string,
      constantId: string,
      body: Omit<CourseConstant, 'id' | 'courseId' | 'createdAt' | 'updatedAt'>,
    ) => request<CourseConstant>('PUT', `/courses/${id}/constants/${constantId}`, body),
    removeConstant: (id: string, constantId: string) =>
      request<void>('DELETE', `/courses/${id}/constants/${constantId}`),
    addMember: (id: string, b: { email: string; role: 'editor' | 'viewer' }) =>
      request('POST', `/courses/${id}/members`, b),
  },
  pages: {
    /** Remembers that you opened the page, for "Where was I"; answers with where you were reading. */
    visit: (id: string) => request<{ place: ReadingPlace | null }>('POST', `/pages/${id}/visit`),
    /** Remembers the heading you are reading under (null: above the first heading). */
    place: (id: string, headingId: string | null) =>
      request<void>('PUT', `/pages/${id}/place`, { headingId }),
    list: (courseId?: string) =>
      get<PageSummary[]>(`/pages${qs({ courseId, limit: courseId ? '500' : undefined })}`),
    /** The pages of all your courses edited last, newest first. */
    recent: (limit: number) => get<PageSummary[]>(`/pages${qs({ limit: String(limit) })}`),
    reorder: (courseId: string, pageIds: string[]) =>
      request<void>('PUT', '/pages/order', { courseId, pageIds }),
    get: (id: string) => get<Page>(`/pages/${id}`),
    create: (b: PageInput & { courseId: string; sourceFileId?: string }) =>
      request<Page>('POST', '/pages', b),
    move: (id: string, courseId: string) => request<Page>('POST', `/pages/${id}/move`, { courseId }),
    update: (id: string, b: PageInput & { baseRevision: number; message?: string }) =>
      request<Page>('PUT', `/pages/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/pages/${id}`),
    revisions: (id: string) => get<PageRevision[]>(`/pages/${id}/revisions`),
    /** Pages that link to this page or to a term on it. */
    bibliography: (id: string) => get<{ id: string; name: string }[]>(`/pages/${id}/bibliography`),
    prerequisites: (id: string) => get<{ id: string; title: string }[]>(`/pages/${id}/prerequisites`),
    references: (id: string) => get<PageReference[]>(`/pages/${id}/references`),
    revision: (id: string, rev: number) =>
      get<{ revision: number; title: string; content: DocJSON }>(`/pages/${id}/revisions/${rev}`),
    restore: (id: string, rev: number, b: { baseRevision: number; message?: string }) =>
      request<Page>('POST', `/pages/${id}/revisions/${rev}/restore`, b),
  },
  /** For a formula card: the same formula elsewhere, and calculators made from its page. */
  /** Pin a formula to your home page, or unpin it (pins are personal). */
  pinFormula: (pageId: string, nodeId: string, pinned: boolean) =>
    pinned
      ? request<void>('POST', '/formulas/pins', { pageId, nodeId })
      : request<void>('DELETE', `/formulas/pins${qs({ pageId, nodeId })}`),
  formulaRelated: (pageId: string, nodeId: string) =>
    get<{
      elsewhere: {
        pageId: string
        nodeId: string | null
        pageTitle: string
        pageType: string
        lectureNumber: number | null
      }[]
      calculators: { id: string; name: string }[]
    }>(`/formulas/related${qs({ pageId, nodeId })}`),
  formulas: (pinned?: boolean) => get<Formula[]>(`/formulas${qs({ pinned: pinned ? '1' : undefined })}`),
  files: {
    /** The latest 200 uploads, or with `originals`, every lecture's original. */
    list: (
      o: {
        courseId?: string
        pageId?: string
        originals?: '1'
        /** Part of the file name. */
        q?: string
        offset?: string
        limit?: string
      } = {},
    ) => get<FileAsset[]>(`/files${qs(o)}`),
    /** With `lectureNumber`, the (single) upload becomes the original of that lecture. */
    upload: (courseId: string, files: File[], pageId?: string, lectureNumber?: number) => {
      const fd = new FormData()
      if (lectureNumber) fd.set('lectureNumber', String(lectureNumber))
      for (const f of files) fd.append('files', f)
      return request<FileAsset[]>('POST', `/files${qs({ courseId, pageId })}`, fd)
    },
    remove: (id: string) => request<void>('DELETE', `/files/${id}`),
    /** Mark an upload as the original of a lecture, or unmark it (null). */
    /** With another `courseId`, the file moves there and becomes the original of that course's lecture. */
    setLecture: (id: string, lectureNumber: number | null, courseId?: string) =>
      request<FileAsset>('PATCH', `/files/${id}/lecture`, { lectureNumber, courseId }),
    /** How many parts drafting the upload takes and about what it costs; no AI. */
    articlePlan: (id: string, pages?: string) =>
      request<ArticlePlan>(
        'GET',
        `/files/${id}/article-plan${pages?.trim() ? `?pages=${encodeURIComponent(pages)}` : ''}`,
      ),
    /** The draft, or with `part` one part of a long upload's draft (see `articlePlan`). */
    articleDraft: (
      id: string,
      fresh?: boolean,
      opts?: { pages?: string; part?: number; earlierHeadings?: string[] },
    ) => request<Kept<ArticleDraft>>('POST', `/files/${id}/article-draft${freshQuery(fresh)}`, opts ?? {}),
    url: (id: string, inline = false) => `/api/files/${id}/download${inline ? '?inline=1' : ''}`,
  },
  lectures: {
    /** Move a lecture (its original, and with `withParts` its pages and calculators) to another course or number. */
    move: (b: {
      courseId: string
      lectureNumber: number
      toCourseId: string
      toLectureNumber: number
      withParts: boolean
    }) => request<{ pages: number; calculators: number }>('POST', '/lectures/move', b),
    /** "Quiz me on this lecture": saved questions first; new ones by AI when none are left, or with `fresh`. */
    quiz: (courseId: string, lectureNumber: number, fresh?: boolean) =>
      request<LectureQuiz>('POST', `/lectures/quiz${freshQuery(fresh)}`, {
        courseId,
        lectureNumber,
        locale: uiLocale(),
      }),
    quizStats: () => get<QuizStats[]>('/lectures/quiz/stats'),
    /** A practice round of saved questions, of a lecture or (null) the whole course; no AI. */
    practice: (courseId: string, lectureNumber: number | null) =>
      request<LectureQuiz>('POST', '/lectures/quiz/practice', { courseId, lectureNumber }),
    questions: (courseId: string, o: { lectureNumber?: number; filter?: QuizFilter; q?: string } = {}) => {
      const params = new URLSearchParams({ courseId, filter: o.filter ?? 'all' })
      if (o.lectureNumber) params.set('lectureNumber', String(o.lectureNumber))
      if (o.q?.trim()) params.set('q', o.q.trim())
      return get<QuizQuestion[]>(`/lectures/quiz/questions?${params}`)
    },
    deleteQuestion: (id: string) => request<void>('DELETE', `/lectures/quiz/questions/${id}`),
    rateQuestion: (id: string, rating: QuizRating | null) =>
      request<void>('PATCH', `/lectures/quiz/questions/${id}`, { rating }),
    /** Questions of the course (editors): share one of yours, write one, correct or remove one. */
    shareQuestion: (id: string) =>
      request<{ courseQuestionId: string }>('POST', `/lectures/quiz/questions/${id}/share`),
    writeCourseQuestion: (b: { pageId: string; question: string; answer: string }) =>
      request<{ courseQuestionId: string }>('POST', '/lectures/course-questions', b),
    editCourseQuestion: (id: string, b: { question: string; answer: string }) =>
      request<void>('PUT', `/lectures/course-questions/${id}`, b),
    removeCourseQuestion: (id: string) => request<void>('DELETE', `/lectures/course-questions/${id}`),
  },
  /** Past exams of a course, their problems tagged by lecture; no AI. */
  pastExams: {
    /** The past exams of all your courses, without the problems' texts. */
    overview: () => get<PastExamsOfCourse[]>('/past-exams/overview'),
    get: (id: string) => get<PastExam>(`/past-exams/${id}`),
    create: (courseId: string, b: PastExamInput) =>
      request<PastExam>('POST', '/past-exams', { courseId, ...b }),
    save: (id: string, b: PastExamInput) => request<PastExam>('PUT', `/past-exams/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/past-exams/${id}`),
    /** Your own calculator for a problem, or none. */
    linkCalculator: (problemId: string, calculatorId: string | null) =>
      request<void>('PUT', `/past-exams/problems/${problemId}/calculator`, { calculatorId }),
  },
  calculators: {
    list: () => get<Calculator[]>('/calculators'),
    get: (id: string) => get<Calculator>(`/calculators/${id}`),
    create: (b: {
      spec: CalculatorSpec
      courseId?: string | null
      origin?: 'manual' | 'ai'
      sourcePageId?: string | null
      lectureNumber?: number | null
    }) => request<Calculator>('POST', '/calculators', b),
    update: (
      id: string,
      b: { spec: CalculatorSpec; courseId: string | null; lectureNumber: number | null },
    ) => request<Calculator>('PUT', `/calculators/${id}`, b),
    remove: (id: string) => request<void>('DELETE', `/calculators/${id}`),
    /** Hide it from the list, the picker and the tutor (pages that embed it keep working), or restore it. */
    archive: (id: string, archived: boolean) =>
      request<Calculator>('PATCH', `/calculators/${id}/archive`, { archived }),
    /** A copy to rework, leaving the original for the pages that embed it. */
    duplicate: (id: string) => request<Calculator>('POST', `/calculators/${id}/duplicate`, {}),
    exportUrl: (id: string, format: 'json' | 'py' | 'html' | 'xlsx') =>
      `/api/calculators/${id}/export?format=${format}`,
  },
  backup: {
    notesUrl: (locale: string) => `/api/backup/notes?locale=${locale === 'bg' ? 'bg' : 'en'}`,
    exportUrl: () => '/api/backup/export',
    /** A course pack for students; `sources` adds the uploads its articles were drafted from. */
    packUrl: (courseId: string, sources: boolean) =>
      `/api/backup/pack/${courseId}${sources ? '?sources=1' : ''}`,
    /** When your last backup download finished (null: never). */
    status: () => get<{ lastBackupAt: string | null }>('/backup/status'),
    preview: (file: File) => {
      const body = new FormData()
      body.set('archive', file)
      return request<BackupSummary>('POST', '/backup/preview', body)
    },
    import: (file: File) => {
      const body = new FormData()
      body.set('archive', file)
      return request<BackupImportResult>('POST', '/backup/import', body)
    },
  },
  search: (q: string) => get<SearchHit[]>(`/search${qs({ q })}`),
  ai: {
    status: () => get<{ configured: boolean }>('/ai/status'),
    /** Review & polish the page, or chosen sections of it (heading ids, or `INTRO_SECTION`). */
    reviewPage: (id: string, sections?: string[], fresh?: boolean) =>
      request<Kept<PageReview>>(
        'POST',
        `/ai/pages/${id}/review${freshQuery(fresh)}`,
        sections?.length ? { sections } : {},
      ),
    /** Questions to check an answer was understood: one call the first time, kept afterwards. */
    quickCheck: (messageId: string) =>
      request<QuickCheck>('POST', `/ai/messages/${messageId}/quick-check`, { locale: uiLocale() }),
    threads: () => get<AiThread[]>('/ai/threads'),
    thread: (id: string) => get<{ thread: AiThread; messages: AiMessage[] }>(`/ai/threads/${id}`),
    /** A topic hub draft for a course, linking to where the topic is covered; nothing is saved. */
    topicHub: (courseId: string, topic: string, fresh?: boolean) =>
      request<Kept<{ content: DocJSON; targets: number; usage: AiUsage | null }>>(
        'POST',
        `/ai/topic-hub${freshQuery(fresh)}`,
        { courseId, topic, locale: uiLocale() },
      ),
    /** Claude's check of a saved calculator, with a proposed correction; nothing is saved. */
    reviewCalculator: (id: string, fresh?: boolean) =>
      request<Kept<CalculatorReview>>('POST', `/ai/calculators/${id}/review${freshQuery(fresh)}`, {
        locale: uiLocale(),
      }),
    /** Proposed changes for "solve for r instead" and the like; nothing is saved. */
    reworkCalculator: (id: string, instructions: string, fresh?: boolean) =>
      request<Kept<CalculatorReview>>('POST', `/ai/calculators/${id}/rework${freshQuery(fresh)}`, {
        locale: uiLocale(),
        instructions,
      }),
    /** Calculators from a description or a solved problem; with `messageId` they are stored with that answer. */
    calculator: (context: string, messageId?: string) =>
      request<{ calculators: CalculatorSpec[]; failed: string[] }>('POST', '/ai/calculator', {
        context,
        messageId,
      }),
  },
  /** Personal access tokens for the MCP server; the token itself comes back only from `create`. */
  tokens: {
    list: () => get<ApiToken[]>('/tokens'),
    create: (name: string, scope: TokenScope = 'read') =>
      request<ApiToken & { token: string }>('POST', '/tokens', { name, scope }),
    revoke: (id: string) => request<void>('DELETE', `/tokens/${id}`),
  },
  overview: {
    get: (courseId: string) => get<CourseOverviewData>(`/overview/${courseId}`),
    /** Star a heading as a key concept, or remove the star (stars are personal). */
    star: (pageId: string, nodeId: string) => request<void>('POST', '/overview/stars', { pageId, nodeId }),
    unstar: (pageId: string, nodeId: string) =>
      request<void>('DELETE', `/overview/stars${qs({ pageId, nodeId })}`),
    /** An AI summary of the course or a lecture, kept for the course; unchanged pages return the kept one. */
    summarize: (courseId: string, scope: SummaryScope) =>
      request<OverviewSummary>('POST', `/overview/${courseId}/summaries`, { scope, locale: uiLocale() }),
  },
  links: {
    list: () => get<UserLink[]>('/links'),
    add: (link: { title: string; url: string; note?: string }) => request<UserLink>('POST', '/links', link),
    remove: (id: string) => request<void>('DELETE', `/links/${id}`),
  },
  study: {
    where: () => get<WhereWasI>('/study/where'),
    /** A checked practice problem of your calculator, right or wrong (checked here, by the engine). */
    practiceResult: (calculatorId: string, correct: boolean) =>
      request<PracticeResultRecorded>('POST', '/study/practice-results', { calculatorId, correct }),
    plans: () => get<ExamPlan[]>('/study/plans'),
    plan: (id: string) => get<ExamPlan>(`/study/plans/${id}`),
    /** Proposes a revision plan in one Claude call and saves it. */
    createPlan: (input: {
      courseId: string
      examDate: string
      minutesPerDay: number
      weekdays: number[]
      pages?: { id: string; confidence: Confidence | null }[]
      note?: string
    }) => request<ExamPlan>('POST', '/study/plans', { ...input, locale: uiLocale() }),
    savePlan: (
      plan: Pick<ExamPlan, 'id' | 'title' | 'examDate' | 'days'> & { minutesPerDay?: number | null },
    ) =>
      request<ExamPlan>('PUT', `/study/plans/${plan.id}`, {
        title: plan.title,
        examDate: plan.examDate,
        days: plan.days,
        ...(plan.minutesPerDay !== undefined && { minutesPerDay: plan.minutesPerDay }),
      }),
    /** About how many minutes each page of the plan's course takes to revise, by page id; no AI. */
    planMinutes: (id: string) => get<Record<string, number>>(`/study/plans/${id}/minutes`),
    /** What the plan's coverage and suggested changes are worked out from (no AI). */
    planReview: (id: string) => get<PlanReviewData>(`/study/plans/${id}/review`),
    deletePlan: (id: string) => request<void>('DELETE', `/study/plans/${id}`),
    /** Pause (kept, out of today's revision) or resume a plan. */
    setPlanActive: (id: string, active: boolean) =>
      request<ExamPlan>('PATCH', `/study/plans/${id}`, { active }),
    exportUrl: (id: string) => `/api/study/plans/${id}/export`,
    importPlan: (courseId: string, plan: unknown, keepProgress: boolean) =>
      request<{ plan: ExamPlan; linked: number; unlinked: number }>('POST', '/study/plans/import', {
        courseId,
        plan,
        keepProgress,
      }),
    /** Send a copy to another member of the plan's course. */
    sharePlan: (id: string, userId: string) =>
      request<{ id: string }>('POST', `/study/plans/${id}/share`, { userId }),
    shares: () => get<PlanShare[]>('/study/shares'),
    acceptShare: (id: string) => request<ExamPlan>('POST', `/study/shares/${id}/accept`),
    declineShare: (id: string) => request<void>('DELETE', `/study/shares/${id}`),
    setTaskDone: (planId: string, itemId: string, done: boolean) =>
      request<ExamPlan>('PATCH', `/study/plans/${planId}/items/${itemId}`, { done }),
    /** Today's tasks of the plans whose exam is ahead. */
    today: () => get<{ today: string; plans: TodaysRevision[] }>('/study/today'),
    /** Today's suggestions: lectures to work on, each with its reason (no AI). */
    picks: () => get<StudyPick[]>('/study/picks'),
    /** Your progress in one course (no AI). */
    progress: (courseId: string) =>
      get<CourseProgress>(`/study/progress?courseId=${encodeURIComponent(courseId)}`),
  },
  /** Timed mock exams: yours only. Only `submit` calls Claude, once per exam. */
  mockExams: {
    list: () => get<MockExamSummary[]>('/mock-exams'),
    options: (courseId: string) => get<MockExamOptions>(`/mock-exams/options${qs({ courseId })}`),
    start: (input: { courseId: string; lectures: number[] | null; count: number; minutes: number }) =>
      request<MockExam>('POST', '/mock-exams', input),
    get: (id: string) => get<MockExam>(`/mock-exams/${id}`),
    saveAnswer: (id: string, questionId: string, answer: string, keepalive = false) =>
      request<void>('PUT', `/mock-exams/${id}/answers/${questionId}`, { answer }, keepalive),
    submit: (id: string) => request<MockExam>('POST', `/mock-exams/${id}/submit`, { locale: uiLocale() }),
    /** Your own verdict on an answer; null goes back to the AI's. */
    verdict: (id: string, questionId: string, grade: MockExamGrade | null) =>
      request<MockExam>('PUT', `/mock-exams/${id}/verdicts/${questionId}`, { grade }),
    remove: (id: string) => request<void>('DELETE', `/mock-exams/${id}`),
  },
  daily: {
    today: () => get<{ day: string; question: DailyQuestion | null }>('/daily/today'),
    /** Makes today's question (one Claude call), or returns it if it was already made. */
    generate: (courseId?: string) =>
      request<DailyQuestion>('POST', '/daily/today', { courseId, locale: uiLocale() }),
    /** Another question, any time: avoids topics and questions already asked. */
    ask: (courseId?: string) => request<DailyQuestion>('POST', '/daily', { courseId, locale: uiLocale() }),
    /** The user's questions, newest first, 30 at a time. */
    list: (params: { courseId?: string; q?: string; offset: number }) =>
      get<DailyQuestion[]>(
        `/daily${qs({ courseId: params.courseId, q: params.q || undefined, offset: String(params.offset) })}`,
      ),
    expand: (id: string, kind: DailyExpansionKind) =>
      request<DailyQuestion>('POST', `/daily/${id}/expand`, { kind, locale: uiLocale() }),
    save: (id: string, labels: { question: string; answer: string; story: string; advanced: string }) =>
      request<{ pageId: string }>('POST', `/daily/${id}/save`, { labels }),
  },
  admin: {
    access: () => get<{ isAdmin: boolean }>('/admin/access'),
    /** How often each feature was used in the last `days` days, by everyone together. */
    featureUsage: (days: number) =>
      get<{ counting: boolean; features: FeatureUsage[] }>(
        `/admin/feature-usage${qs({ days: String(days) })}`,
      ),
    claudeCalls: (offset: number) =>
      get<ClaudeApiCallsPage>(`/admin/claude-calls${qs({ limit: '50', offset: String(offset) })}`),
  },
}

/** POST /api/ai/chat and yield server-sent events as they arrive. */
export async function* streamChat(
  body: {
    threadId?: string
    mode: string
    message: string
    attachments?: AiAttachment[]
    courseIds?: string[]
    pageIds?: string[]
  },
  signal?: AbortSignal,
): AsyncGenerator<AiStreamEvent> {
  const res = await apiFetch('/api/ai/chat', {
    method: 'POST',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => ({}))
    throw new ApiError(res.status, (data as { error?: string }).error ?? res.statusText)
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += value
    let i = buf.indexOf('\n\n')
    while (i >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 2)
      if (line.startsWith('data:')) yield JSON.parse(line.slice(5)) as AiStreamEvent
      i = buf.indexOf('\n\n')
    }
  }
}
