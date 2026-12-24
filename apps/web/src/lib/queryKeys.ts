import type { QuizFilter } from '@nc/shared'
import type { QueryClient } from '@tanstack/react-query'

/**
 * Query keys of the study screens in one place, with what each change must refresh. Other screens still write their
 * keys inline; move them here as they are touched (roadmap: Query keys in one place).
 */
export const studyKeys = {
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
  qc.invalidateQueries({ queryKey: ['study', 'progress'] })
}

/** After a practice problem result is recorded: suggestions and progress count it. */
export function invalidatePractice(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.picks })
  qc.invalidateQueries({ queryKey: ['study', 'progress'] })
}

/** After a mock exam is started, submitted, marked or deleted: the list and progress show it. */
export function invalidateMockExams(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.mockExams })
  qc.invalidateQueries({ queryKey: ['study', 'progress'] })
}

/** After a plan is made, changed, paused, accepted or deleted. */
export function invalidatePlans(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: studyKeys.plans })
  qc.invalidateQueries({ queryKey: studyKeys.picks })
}
