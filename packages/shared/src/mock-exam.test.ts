import { describe, expect, it } from 'vitest'
import { seededRandom } from './calculator-practice'
import {
  type ExamCandidate,
  type MockExamQuestion,
  drawExam,
  missedByLecture,
  mockExamScore,
  verdictOf,
} from './mock-exam'

const make = (kind: ExamCandidate['kind'], lectureNumber: number | null, n: number) =>
  Array.from({ length: n }, (_, i) => ({ kind, lectureNumber, id: `${kind}-${lectureNumber}-${i}` }))
const lecturesOf = (drawn: ExamCandidate[]) => {
  const counts: Record<string, number> = {}
  for (const c of drawn) counts[String(c.lectureNumber)] = (counts[String(c.lectureNumber)] ?? 0) + 1
  return counts
}

describe('drawExam', () => {
  it('spreads the questions over the lectures, more where past exams did', () => {
    const pool = [...make('question', 1, 10), ...make('question', 2, 10), ...make('question', 3, 10)]
    for (let seed = 1; seed <= 20; seed++) {
      expect(lecturesOf(drawExam(pool, 9, new Map(), seededRandom(seed)))).toEqual({ 1: 3, 2: 3, 3: 3 })
      // Weights 1, 4 and 1: two thirds from lecture 2.
      expect(lecturesOf(drawExam(pool, 6, new Map([[2, 3]]), seededRandom(seed)))).toEqual({
        1: 1,
        2: 4,
        3: 1,
      })
    }
  })

  it('draws each question once, in lecture order, and stops when none are left', () => {
    const pool = [...make('question', null, 2), ...make('question', 2, 1), ...make('question', 1, 3)]
    const drawn = drawExam(pool, 20, new Map([[2, 9]]), seededRandom(3))
    expect(drawn).toHaveLength(6)
    expect(new Set(drawn.map((c) => c.id)).size).toBe(6)
    expect(drawn.map((c) => c.lectureNumber)).toEqual([1, 1, 1, 2, null, null])
    expect(drawExam([], 5, new Map())).toEqual([])
  })

  it('keeps calculations to half, unless there is nothing else', () => {
    const count = (drawn: ExamCandidate[]) => drawn.filter((c) => c.kind === 'calculator').length
    const pool = [...make('calculator', 1, 20), ...make('question', 1, 20)]
    for (let seed = 1; seed <= 20; seed++)
      expect(count(drawExam(pool, 10, new Map(), seededRandom(seed)))).toBeLessThanOrEqual(5)
    expect(count(drawExam(make('calculator', 1, 8), 6, new Map()))).toBe(6)
    expect(drawExam([...make('calculator', 1, 8), ...make('question', 2, 1)], 6, new Map())).toHaveLength(6)
  })

  it('differs from one exam to the next', () => {
    const pool = make('question', 1, 30)
    const ids = (seed: number) =>
      drawExam(pool, 5, new Map(), seededRandom(seed)).map((c) => (c as unknown as { id: string }).id)
    expect(ids(1)).toEqual(ids(1))
    expect(ids(1)).not.toEqual(ids(2))
  })
})

describe('results', () => {
  const q = (id: string, lectureNumber: number | null) => ({ id, lectureNumber }) as MockExamQuestion
  const questions = [q('a', 2), q('b', 1), q('c', null), q('d', 1), q('e', 1)]
  const results = {
    a: { grade: 'incorrect', feedback: 'x' },
    b: { grade: 'incorrect', feedback: 'x', override: 'correct' },
    c: { grade: 'partly', feedback: 'x' },
    d: { grade: 'correct', feedback: 'x', override: 'partly' },
    e: { grade: null, feedback: null, ungraded: 'source' },
  } as const

  it('counts your verdict before the AI’s', () => {
    expect(verdictOf(results.b)).toBe('correct')
    expect(verdictOf({ ...results.b, override: null })).toBe('incorrect')
    expect(verdictOf(undefined)).toBeNull()
    expect(mockExamScore(questions, results)).toEqual({ correct: 1, partly: 2, incorrect: 1, open: 1 })
  })

  it('groups what to go back to by lecture, pages without one last', () => {
    expect(
      missedByLecture({ questions, results }).map((g) => [g.lectureNumber, g.questions.map((x) => x.id)]),
    ).toEqual([
      [1, ['d']],
      [2, ['a']],
      [null, ['c']],
    ])
  })
})
