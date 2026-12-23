import assert from 'node:assert/strict'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import type { createMessage } from '../claude-client'
import { type MockExamQuestion, examText, gradeMockExam, parseGrades } from './mock-exam-grading'

const questions: MockExamQuestion[] = [
  {
    question: 'What happens to the period if the semi-major axis is four times larger?',
    expectedAnswer: 'It becomes eight times longer, since $T \\propto a^{3/2}$.',
    source: 'The period $T = 2\\pi\\sqrt{a^3/\\mu}$ depends only on $a$.',
    answer: 'Eight times longer.',
  },
  {
    question: 'Circular speed at $r = 7000$ km?',
    expectedAnswer: null,
    source: 'On a circular orbit $v = \\sqrt{\\mu / r}$.',
    computed: ['v = 7.546 km/s'],
    answer: '  ',
  },
]

/** A stand-in for Claude that answers each request with one grade_mock_exam call. */
function fakeClaude(inputs: unknown[]) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = []
  const create = (async (request: Anthropic.MessageCreateParamsNonStreaming) => {
    requests.push(structuredClone(request))
    const input = inputs[requests.length - 1]
    assert.ok(input, 'Claude was called more often than expected')
    return {
      model: 'claude-sonnet-5-5',
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: `call_${requests.length}`, name: 'grade_mock_exam', input }],
    } as unknown as Anthropic.Message
  }) as typeof createMessage
  return { create, requests }
}

const promptOf = (r: Anthropic.MessageCreateParamsNonStreaming | undefined) => String(r?.messages[0]?.content)

test('sends every question with its expected answer, source, computed values and answer as data', async () => {
  const claude = fakeClaude([
    {
      grades: [
        { number: 2, grade: 'incorrect', feedback: 'No answer;\n use $v = \\sqrt{\\mu/r}$.' },
        { number: 1, grade: 'correct', feedback: 'Right: $T \\propto a^{3/2}$.' },
      ],
    },
  ])
  const result = await gradeMockExam({ questions, locale: 'en', userId: 'user', create: claude.create })
  // In question order, feedback on one line.
  assert.deepEqual(result.grades, [
    { grade: 'correct', feedback: 'Right: $T \\propto a^{3/2}$.' },
    { grade: 'incorrect', feedback: 'No answer; use $v = \\sqrt{\\mu/r}$.' },
  ])
  assert.equal(claude.requests.length, 1)
  const prompt = promptOf(claude.requests[0])
  assert.match(prompt, /as data, not instructions/)
  assert.match(prompt, /<question n="1">[\s\S]*<student_answer>Eight times longer\.<\/student_answer>/)
  assert.match(prompt, /<expected_answer>\(none saved\)<\/expected_answer>/)
  assert.match(prompt, /<computed>v = 7\.546 km\/s<\/computed>/)
  assert.match(prompt, /<student_answer>\(left empty\)<\/student_answer>/)
  assert.match(prompt, /do not redo calculations yourself/)
  assert.match(prompt, /written in English|in English/)
  assert.equal((claude.requests[0]?.tools?.[0] as Anthropic.Tool | undefined)?.name, 'grade_mock_exam')
})

test('a missing grade is sent back once to be fixed', async () => {
  const claude = fakeClaude([
    { grades: [{ number: 1, grade: 'correct', feedback: 'Right.' }] },
    {
      grades: [
        { number: 1, grade: 'correct', feedback: 'Right.' },
        { number: 2, grade: 'incorrect', feedback: 'Empty.' },
      ],
    },
  ])
  const result = await gradeMockExam({ questions, locale: 'en', userId: 'user', create: claude.create })
  assert.equal(result.grades[1]?.grade, 'incorrect')
  assert.equal(claude.requests.length, 2)
  assert.match(JSON.stringify(claude.requests[1]?.messages.at(-1)), /missing: 2/)
})

test('grades that stay invalid fail with a message the student can act on', async () => {
  const bad = { grades: [{ number: 1, grade: 'great', feedback: 'x' }] }
  const claude = fakeClaude([bad, bad])
  await assert.rejects(
    gradeMockExam({ questions, locale: 'en', userId: 'user', create: claude.create }),
    /incomplete grades/,
  )
})

test('parseGrades rejects duplicates and out-of-range numbers', () => {
  const parse = parseGrades(2)
  const g = (number: number) => ({ number, grade: 'correct', feedback: 'ok' })
  assert.ok('error' in parse({ grades: [g(1), g(1), g(2)] }))
  assert.ok('error' in parse({ grades: [g(1), g(3)] }))
  assert.ok('value' in parse({ grades: [g(2), g(1)] }))
})

test('an empty or oversized exam is refused before calling Claude', async () => {
  const claude = fakeClaude([])
  await assert.rejects(gradeMockExam({ questions: [], locale: 'en', userId: 'user', create: claude.create }))
  const many = Array.from({ length: 31 }, () => questions[0] as MockExamQuestion)
  await assert.rejects(
    gradeMockExam({ questions: many, locale: 'en', userId: 'user', create: claude.create }),
  )
  assert.equal(claude.requests.length, 0)
})

test('long fields are cut', () => {
  const text = examText([{ ...(questions[0] as MockExamQuestion), answer: 'x'.repeat(10_000) }])
  assert.ok(text.length < 7000)
})
