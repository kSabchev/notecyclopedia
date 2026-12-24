import type { AiUsage } from './types'

/**
 * Timed mock exams (ADR-008): questions from your saved questions and your course calculators, typed answers, one
 * grading request when you submit. Shared by the server and the web app.
 */

export const MOCK_EXAM_GRADES = ['correct', 'partly', 'incorrect'] as const
export type MockExamGrade = (typeof MOCK_EXAM_GRADES)[number]

/** Questions in one exam, and the time given for it, in minutes. */
export const MOCK_EXAM_COUNTS = [5, 10, 15, 20] as const
export const MOCK_EXAM_MINUTES = { min: 5, max: 240, perQuestion: 3 } as const
export const MOCK_EXAM_ANSWER_MAX = 4000
/** Answers typed in the last seconds still arrive; later ones are refused. */
export const MOCK_EXAM_GRACE_MS = 30_000

/** A calculation: the calculator's name, what is given and what to find, each already with its unit. */
export interface MockExamCalculation {
  calculatorId: string | null
  name: string
  given: { label: string; value: number; unit?: string }[]
  find: { label: string; unit?: string }[]
  /** The past exam problem it is like, e.g. "June 2025, 2b"; null for one from your course calculators. */
  like: string | null
}

/** A question of the exam as it was when the exam started. */
export interface MockExamQuestion {
  id: string
  /** The page it is about; null for a calculation. */
  pageId: string | null
  pageTitle: string | null
  nodeId: string | null
  section: string | null
  lectureNumber: number | null
  /** Markdown; empty for a calculation. */
  question: string
  /** The past exam problem it is, e.g. "June 2025, 2b"; exams from before these could be asked have none. */
  pastExam?: string
  calculation: MockExamCalculation | null
  /** The saved answer, and the values the calculator engine computed: only once the exam is submitted. */
  expected: string | null
  computed: string[] | null
}

/** How one answer was graded. `grade` is null when it could not be sent to AI (see `ungraded`). */
export interface MockExamResult {
  grade: MockExamGrade | null
  /** One line from the AI; null for an empty answer, which is not sent. */
  feedback: string | null
  /**
   * Why the AI did not grade it: its page is hidden from AI, moved or deleted (`source`), or it is a past exam problem
   * with neither an answer nor an example to compare with (`answer`).
   */
  ungraded?: 'source' | 'answer'
  /** Your own verdict, which counts instead of the AI's. */
  override?: MockExamGrade | null
}

export interface MockExam {
  id: string
  courseId: string
  /** The lectures chosen; null for the whole course. */
  lectures: number[] | null
  minutes: number
  startedAt: string
  submittedAt: string | null
  gradedAt: string | null
  /** Time left when the server answered, so the clock does not depend on the student's device. */
  remainingMs: number
  questions: MockExamQuestion[]
  /** By question id. */
  answers: Record<string, string>
  results: Record<string, MockExamResult>
  usage: AiUsage | null
}

/** One exam in a list, with how it went. */
export interface MockExamSummary {
  id: string
  courseId: string
  lectures: number[] | null
  minutes: number
  startedAt: string
  submittedAt: string | null
  graded: boolean
  score: MockExamScore
}

/** What a course has for a mock exam, by lecture, and what grading costs. */
export interface MockExamOptions {
  lectures: {
    lectureNumber: number | null
    questions: number
    calculators: number
    /** Past exam problems whose text is saved, which can be asked as they were. */
    pastExamQuestions: number
    /** All past exam problems of the lecture, which decide its share of the exam. */
    pastExamProblems: number
  }[]
  /** About what grading a question costs, in dollars; null when the model has no known price. */
  costPerQuestion: number | null
  aiConfigured: boolean
}

export interface MockExamScore {
  correct: number
  partly: number
  incorrect: number
  /** Without a verdict yet. */
  open: number
}

/** The verdict that counts: yours, else the AI's. */
export const verdictOf = (result: MockExamResult | undefined): MockExamGrade | null =>
  result?.override ?? result?.grade ?? null

export function mockExamScore(
  questions: { id: string }[],
  results: Record<string, MockExamResult>,
): MockExamScore {
  const score: MockExamScore = { correct: 0, partly: 0, incorrect: 0, open: 0 }
  for (const q of questions) score[verdictOf(results[q.id]) ?? 'open']++
  return score
}

/** Questions to go back to, by lecture (pages without one last): graded partly or incorrect. */
export function missedByLecture(exam: Pick<MockExam, 'questions' | 'results'>) {
  const groups = new Map<number | null, MockExamQuestion[]>()
  for (const q of exam.questions) {
    const verdict = verdictOf(exam.results[q.id])
    if (verdict === null || verdict === 'correct') continue
    groups.set(q.lectureNumber, [...(groups.get(q.lectureNumber) ?? []), q])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER))
    .map(([lectureNumber, questions]) => ({ lectureNumber, questions }))
}

/** When the time is up, in milliseconds. */
export const mockExamEnd = (exam: { startedAt: string; minutes: number }) =>
  new Date(exam.startedAt).getTime() + exam.minutes * 60_000

/** A question that can be drawn for an exam. */
export interface ExamCandidate {
  lectureNumber: number | null
  kind: 'question' | 'pastExam' | 'calculator'
}

/**
 * Draws `count` questions spread over the lectures: a lecture past exams drew on more gets more, in proportion to one
 * plus its past exam problems. Within a lecture the order is random. Calculations are at most half of the exam, unless
 * there is nothing else left. Returned in lecture order.
 */
export function drawExam<T extends ExamCandidate>(
  pool: T[],
  count: number,
  pastExamProblems: Map<number, number>,
  random: () => number = Math.random,
): T[] {
  const byLecture = new Map<number | null, T[]>()
  const shuffled = pool
    .map((c) => ({ c, r: random() }))
    .sort((a, b) => a.r - b.r)
    .map(({ c }) => c)
  for (const c of shuffled) byLecture.set(c.lectureNumber, [...(byLecture.get(c.lectureNumber) ?? []), c])
  const taken = new Map<number | null, number>()
  const drawn: T[] = []
  const maxCalculations = Math.ceil(count / 2)
  while (drawn.length < count) {
    const calculations = drawn.filter((c) => c.kind === 'calculator').length
    const questionsLeft = [...byLecture.values()].some((list) => list.some((c) => c.kind !== 'calculator'))
    const allowed = (c: T) => c.kind !== 'calculator' || calculations < maxCalculations || !questionsLeft
    // The lecture whose share is furthest behind its weight.
    let next: number | null | undefined
    let best = -1
    for (const [lecture, list] of byLecture) {
      if (!list.some(allowed)) continue
      const weight = 1 + (lecture === null ? 0 : (pastExamProblems.get(lecture) ?? 0))
      const share = weight / ((taken.get(lecture) ?? 0) + 1)
      if (share > best) {
        best = share
        next = lecture
      }
    }
    if (next === undefined) break
    const list = byLecture.get(next) as T[]
    const [picked] = list.splice(list.findIndex(allowed), 1)
    drawn.push(picked as T)
    taken.set(next, (taken.get(next) ?? 0) + 1)
  }
  return drawn.sort(
    (a, b) => (a.lectureNumber ?? Number.MAX_SAFE_INTEGER) - (b.lectureNumber ?? Number.MAX_SAFE_INTEGER),
  )
}
