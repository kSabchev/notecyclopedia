import type { QuizFilter } from '@nc/shared'
import type { QueryClient } from '@tanstack/react-query'

/**
 * Every query key of the app (`node scripts/check-boundaries.mjs`, part of `pnpm lint`, refuses them elsewhere). A key
 * that starts with another is refreshed with it: `keys.pages.any` covers every list of pages.
 */
export const keys = {
  courses: ['courses'] as const,
  members: (courseId: string) => ['members', courseId] as const,
  /** A course's own constants. */
  constants: (courseId: string | null | undefined) => ['course-constants', courseId] as const,
  pages: {
    any: ['pages'] as const,
    /** Home's few recently edited pages; not a full list. */
    recent: ['pages', 'recent'] as const,
    ofCourse: (courseId: string | null | undefined) => ['pages', 'course', courseId] as const,
  },
  anyPage: ['page'] as const,
  page: (id: string | null | undefined) => ['page', id] as const,
  revisions: (pageId: string) => ['revisions', pageId] as const,
  revision: (pageId: string, revision: number) => ['revision', pageId, revision] as const,
  /** Pages that link to a page. */
  references: (pageId: string) => ['references', pageId] as const,
  prerequisites: (pageId: string, updatedAt: string) => ['prerequisites', pageId, updatedAt] as const,
  formulas: {
    any: ['formulas'] as const,
    all: ['formulas', 'all'] as const,
    pinned: ['formulas', 'pinned'] as const,
    related: (pageId: string, nodeId: string) => ['formula-related', pageId, nodeId] as const,
  },
  calculators: ['calculators'] as const,
  files: {
    any: ['files'] as const,
    /** Home's few latest uploads; not a full list. */
    recent: ['files', 'recent'] as const,
    originals: ['files', 'originals'] as const,
    list: (query: string, courseId: string | undefined) => ['files', 'list', query, courseId] as const,
    ofPage: (pageId: string) => ['files', 'page', pageId] as const,
    ofCourse: (courseId: string) => ['files', 'course', courseId] as const,
    bibliography: (pageId: string, revision: number) => ['files', 'bibliography', pageId, revision] as const,
  },
  fileText: (id: string) => ['file-text', id] as const,
  articlePlan: (fileId: string, pages: string) => ['article-plan', fileId, pages] as const,
  overview: {
    any: ['overview'] as const,
    ofCourse: (courseId: string) => ['overview', courseId] as const,
  },
  links: ['links'] as const,
  search: (query: string) => ['search', query] as const,
  aiStatus: ['ai-status'] as const,
  aiThreads: ['ai-threads'] as const,
  tokens: ['tokens'] as const,
  backupStatus: ['backup', 'status'] as const,
  admin: {
    access: ['admin', 'access'] as const,
    claudeCalls: ['admin', 'claude-calls'] as const,
    featureUsage: (days: number) => ['admin', 'feature-usage', days] as const,
  },
}

/** The study screens' keys; what a change must refresh is below. */
export const studyKeys = {
  any: ['study'] as const,
  /** "Where was I" on Home. */
  where: ['study', 'where'] as const,
  today: ['study', 'today'] as const,
  /** Copies of plans waiting to be accepted. */
  shares: ['study', 'shares'] as const,
  daily: {
    any: ['daily'] as const,
    today: ['daily', 'today'] as const,
    lists: ['daily', 'list'] as const,
    list: (courseId: string, query: string) => ['daily', 'list', courseId, query] as const,
  },
  /** The past exams of all your courses. */
  pastExams: ['past-exams'] as const,
  pastExam: (id: string) => ['past-exam', id] as const,
  /** Saved questions per lecture, for lecture cards, Practise and Exam prep. */
  quizStats: ['quiz-stats'] as const,
  /** Every list of saved questions. */
  quizQuestions: ['quiz-questions'] as const,
  quizQuestionList: (courseId: string, lecture: number | null, filter: QuizFilter, query: string) =>
    ['quiz-questions', courseId, lecture, filter, query] as const,
  /** Today's suggestions: they depend on ratings and on exam plans. */
  picks: ['study', 'picks'] as const,
  plans: ['study', 'plans'] as const,
  plan: (id: string) => ['study', 'plan', id] as const,
  planMinutes: (id: string) => ['study', 'plan-minutes', id] as const,
  /** What your practice says about a plan's lectures. */
  planReview: (id: string) => ['study', 'plan-review', id] as const,
  /** Your progress in a course: it depends on ratings. */
  anyProgress: ['study', 'progress'] as const,
  progress: (courseId: string) => ['study', 'progress', courseId] as const,
  /** Your mock exams, in a list. */
  mockExams: ['mock-exams', 'list'] as const,
  mockExam: (id: string) => ['mock-exams', 'one', id] as const,
  /** What a course has for a mock exam. */
  mockOptions: (courseId: string) => ['mock-exams', 'options', courseId] as const,
}

/** After a rating, or a saved or course question added, changed or removed. */
export function invalidateQuiz(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.quizStats })
  qc.invalidateQueries({ queryKey: studyKeys.quizQuestions })
  qc.invalidateQueries({ queryKey: studyKeys.picks })
  qc.invalidateQueries({ queryKey: studyKeys.anyProgress })
}

/** After a practice problem result is recorded: suggestions and progress count it. */
export function invalidatePractice(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.picks })
  qc.invalidateQueries({ queryKey: studyKeys.anyProgress })
}

/** After a mock exam is started, submitted, marked or deleted: the list and progress show it. */
export function invalidateMockExams(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.mockExams })
  qc.invalidateQueries({ queryKey: studyKeys.anyProgress })
}

/** After a plan is made, changed, paused, accepted or deleted. */
export function invalidatePlans(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.plans })
  qc.invalidateQueries({ queryKey: studyKeys.picks })
}
