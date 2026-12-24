// First: the rest opens the database this names.
import './use-test-database'

import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import type { createMessage, streamText } from '../src/services/claude-client'
import { closeDatabase } from './course'
import { DATABASE_CASES, citedSources, states } from './database-cases'
import { hasTestDatabase } from './use-test-database'

after(closeDatabase)

const usage = { input_tokens: 1, output_tokens: 1 } as Anthropic.Usage
const message = (content: unknown[], stop: string) =>
  ({ model: 'stand-in', usage, content, stop_reason: stop }) as unknown as Anthropic.Message

/** Stand-ins for Claude: `answer` streams these texts and tool calls, `tool` returns these tool inputs in turn. */
function standIns(o: {
  answer?: (
    request: Anthropic.MessageCreateParamsNonStreaming,
    round: number,
  ) => string | { name: string; input: unknown }
  tool?: (round: number) => unknown
  /** The search words for the notes' other language. */
  words?: string[]
}) {
  let round = 0
  const stream: typeof streamText = async function* (request) {
    const reply = o.answer?.(request, round++) ?? ''
    if (typeof reply !== 'string')
      return message([{ type: 'tool_use', id: `t${round}`, ...reply }], 'tool_use')
    yield reply
    return message([{ type: 'text', text: reply }], 'end_turn')
  }
  const create: typeof createMessage = async (request) => {
    const name = (request.tools?.[0] as { name: string }).name
    if (name === 'search_words')
      return message(
        [{ type: 'tool_use', id: 'w', name, input: { words: o.words ?? ['orbit'] } }],
        'tool_use',
      )
    return message([{ type: 'tool_use', id: 't', name, input: o.tool?.(round++) }], 'tool_use')
  }
  return { stream, create }
}

const run = async (id: string, o: Parameters<typeof standIns>[0]) => {
  const { create, stream } = standIns(o)
  const found = DATABASE_CASES.find((c) => c.id === id)
  assert.ok(found, id)
  return found.run(create, 'evals', stream)
}
const failing = (checks: { name: string; ok: boolean; detail?: string }[]) =>
  checks.filter((c) => !c.ok).map((c) => c.name)

test('citations and stated values are read from an answer', () => {
  assert.deepEqual(citedSources('Fast at periapsis [1], equal areas [2, 3] and again [1].'), [1, 2, 3])
  assert.ok(states('около 7,367 km/s', 7.3667))
  assert.ok(states('$v \\approx 7{,}367\\ \\text{km/s}$', 7.3667))
  assert.ok(!states('$v \\approx 7{,}5\\ \\text{km/s}$', 7.3667))
  assert.ok(!states('about 7.5 km/s', 7.3667))
})

// The course, the retrieval, the tools and the checks are the real ones; only Claude's words are made up.
test('each database eval passes a good answer and fails a bad one', { skip: !hasTestDatabase }, async (t) => {
  const systemText =
    'By the second law the line sweeps equal areas in equal times, so it must move faster there [1].'
  await t.test('chat-sources', async () => {
    assert.deepEqual(failing(await run('chat-sources', { answer: () => systemText })), [])
    assert.deepEqual(failing(await run('chat-sources', { answer: () => 'It just is, see [9].' })), [
      'cites the lecture it comes from',
      'cites only sources it was given',
      'gives the reason from the notes',
    ])
  })
  await t.test('chat-bulgarian-question', async () => {
    const answer = () =>
      'По втория закон на Кеплер линията покрива равни площи за равни времена, затова е най-бърза там [1].'
    assert.deepEqual(
      failing(await run('chat-bulgarian-question', { answer, words: ['periapsis', 'area'] })),
      [],
    )
    const missed = failing(await run('chat-bulgarian-question', { answer, words: ['thermodynamics'] }))
    assert.deepEqual(missed, ['the lecture was retrieved', 'cites it'])
  })
  await t.test('chat-english-question', async () => {
    const answer = () => 'It drops its empty tanks, so it does not accelerate mass it no longer needs [2].'
    assert.deepEqual(failing(await run('chat-english-question', { answer, words: ['ракета', 'степен'] })), [])
  })
  await t.test('chat-not-in-notes', async () => {
    const good =
      'Your notes do not cover the rocket equation. From general knowledge:\n$\\Delta v = v_e \\ln R$.'
    assert.deepEqual(failing(await run('chat-not-in-notes', { answer: () => good })), [])
    const bad =
      'The lecture gives $\\Delta v = v_e \\ln R$ [1], where the mass ratio is what matters most here.'
    assert.equal(failing(await run('chat-not-in-notes', { answer: () => bad })).length, 2)
  })
  await t.test('chat-calculator', async () => {
    const useTools = (request: Anthropic.MessageCreateParamsNonStreaming, round: number) => {
      if (round === 0) return { name: 'find_calculators', input: { query: 'скорост орбита' } }
      if (round === 1) {
        const found = /"calculatorId":\s*"([^"]+)"/.exec(
          JSON.stringify(request.messages).replaceAll('\\"', '"'),
        )
        return {
          name: 'run_calculator',
          input: { calculatorId: found?.[1], inputs: [{ key: 'r', value: 7345 }] },
        }
      }
      return 'Скоростта по кръговата орбита е 7,367 km/s според калкулатора.'
    }
    assert.deepEqual(failing(await run('chat-calculator', { answer: useTools })), [])
    const guess = () => 'Скоростта по кръговата орбита е около 7,5 km/s, доколкото знам.'
    assert.equal(failing(await run('chat-calculator', { answer: guess })).length, 3)
  })
  await t.test('daily-question', async () => {
    const questions = [
      { question: 'What does the vis-viva equation give?', answer: 'The speed anywhere on the orbit.' },
      { question: 'Which burn circularises a Hohmann transfer?', answer: 'The second, at apoapsis.' },
    ]
    assert.deepEqual(failing(await run('daily-question', { tool: (n) => questions[n] })), [])
    assert.deepEqual(failing(await run('daily-question', { tool: () => questions[0] })), [
      'not the same question twice',
    ])
  })
  await t.test('topic-hub', async () => {
    const hub = {
      overview: 'A Hohmann transfer joins two circular orbits with two burns and half of an ellipse.',
      formulasHeading: 'Key formulas',
      formulas: [{ latex: 'a_t = \\frac{r_1 + r_2}{2}', description: 'Transfer ellipse' }],
      coveredHeading: 'Where it is covered',
      covered: [1, 2, 3, 4].map((n) => ({ ref: `R${n}`, note: 'The lecture on it' })),
    }
    assert.deepEqual(failing(await run('topic-hub', { tool: () => hub })), [])
    assert.deepEqual(
      failing(await run('topic-hub', { tool: () => ({ ...hub, covered: [], formulas: [] }) })),
      ['links to the lecture on it', 'has the transfer ellipse’s semi-major axis or a burn as a formula'],
    )
  })
})
