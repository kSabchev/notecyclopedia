import type Anthropic from '@anthropic-ai/sdk'
import { issuesText } from '@nc/format'
import { type AiUsage, type Locale, MOCK_EXAM_GRADES, type MockExamGrade, notesLanguage } from '@nc/shared'
import { z } from 'zod'
import { type ToolOutcome, callTool } from '../ai-tool'
import { createMessage } from '../claude-client'
import { mockExamGradingPrompt } from '../prompts'

/**
 * Grading a submitted mock exam with AI, in one request (ADR-008, roadmap 2.4 step 1). The caller selects the
 * questions and source passages, from AI-visible pages only; this module only builds the request and checks the answer.
 */

export interface GradedQuestion {
  question: string
  /** The saved model answer; null when there is none. */
  expectedAnswer: string | null
  /** The passage of the notes the question comes from. */
  source: string
  /** Values the calculator engine computed for a calculation question, e.g. "v = 7.546 km/s". */
  computed?: string[]
  /** What the student typed. */
  answer: string
}

export interface MockExamGrading {
  grades: { grade: MockExamGrade; feedback: string }[]
  usage: AiUsage | null
}

/** Long fields are cut so one exam stays one modest request. */
const LIMITS = { question: 4000, expected: 4000, source: 4000, answer: 4000 }
export const MOCK_EXAM_MAX_QUESTIONS = 30

const gradeTool: Anthropic.Tool = {
  name: 'grade_mock_exam',
  description: 'Return one grade with one line of feedback for every question, by its number.',
  input_schema: {
    type: 'object',
    required: ['grades'],
    properties: {
      grades: {
        type: 'array',
        items: {
          type: 'object',
          required: ['number', 'grade', 'feedback'],
          properties: {
            number: { type: 'integer', description: 'The question number, from 1' },
            grade: { type: 'string', enum: [...MOCK_EXAM_GRADES] },
            feedback: { type: 'string', description: 'One line for the student; LaTeX in $…$' },
          },
        },
      },
    },
  },
}

const gradesSchema = z.object({
  grades: z.array(
    z.object({
      number: z.number().int().min(1),
      grade: z.enum(MOCK_EXAM_GRADES),
      feedback: z.string().trim().min(1).max(600),
    }),
  ),
})

/** Exactly one grade per question, in question order. */
export function parseGrades(count: number) {
  return (input: unknown): ToolOutcome<MockExamGrading['grades']> => {
    const parsed = gradesSchema.safeParse(input)
    if (!parsed.success) return { error: issuesText(parsed.error) }
    const byNumber = new Map(parsed.data.grades.map((g) => [g.number, g]))
    const missing = Array.from({ length: count }, (_, i) => i + 1).filter((n) => !byNumber.has(n))
    if (missing.length) return { error: `Grade every question; missing: ${missing.join(', ')}` }
    if (parsed.data.grades.length !== count)
      return { error: `Give exactly one grade for each of ${count} questions` }
    return {
      value: Array.from({ length: count }, (_, i) => {
        const g = byNumber.get(i + 1) as (typeof parsed.data.grades)[number]
        return { grade: g.grade, feedback: g.feedback.replace(/\s*\n\s*/g, ' ') }
      }),
    }
  }
}

/**
 * A past exam problem to grade against its saved answer, a solved example like it, or both. Null without either: the
 * AI would then grade from memory, so the student marks it.
 */
export function pastExamToGrade(o: {
  question: string
  expected: string | null
  example: string | null
  answer: string
}): GradedQuestion | null {
  if (!o.expected && !o.example) return null
  return {
    question: o.question,
    expectedAnswer: o.expected,
    source: o.example
      ? `(An example that is solved in a similar way. Its numbers may differ.)\n${o.example}`
      : (o.expected ?? ''),
    answer: o.answer,
  }
}

const tag = (name: string, body: string, max: number) => `<${name}>${body.slice(0, max)}</${name}>`

/** The exam as tagged text: one <question n="…"> block per question. */
export function examText(questions: GradedQuestion[]): string {
  return questions
    .map((q, i) =>
      [
        `<question n="${i + 1}">`,
        tag('asked', q.question, LIMITS.question),
        tag('expected_answer', q.expectedAnswer?.trim() || '(none saved)', LIMITS.expected),
        tag('source', q.source, LIMITS.source),
        q.computed?.length ? tag('computed', q.computed.join('; '), LIMITS.expected) : '',
        tag('student_answer', q.answer.trim() || '(left empty)', LIMITS.answer),
        '</question>',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n')
}

export async function gradeMockExam(o: {
  questions: GradedQuestion[]
  locale: Locale
  userId: string
  create?: typeof createMessage
}): Promise<MockExamGrading> {
  if (!o.questions.length || o.questions.length > MOCK_EXAM_MAX_QUESTIONS)
    throw new Error(`A mock exam has 1 to ${MOCK_EXAM_MAX_QUESTIONS} questions`)
  const sample = o.questions.map((q) => `${q.question} ${q.source}`).join(' ')
  const { value, usage } = await callTool({
    feature: 'mock-exam-grading',
    userId: o.userId,
    create: o.create ?? createMessage,
    tool: gradeTool,
    // Room for adaptive thinking as well as about 100 tokens of grade and feedback per question.
    maxTokens: 4000 + 300 * o.questions.length,
    prompt: mockExamGradingPrompt({
      language: notesLanguage(sample, o.locale),
      questions: examText(o.questions),
    }),
    parse: parseGrades(o.questions.length),
    messages: { invalid: 'The AI returned incomplete grades. Try again.' },
  })
  return { grades: value, usage }
}
