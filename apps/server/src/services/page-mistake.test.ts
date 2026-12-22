import assert from 'node:assert/strict'
import { test } from 'node:test'
import type Anthropic from '@anthropic-ai/sdk'
import { streamAnswer } from './chat'
import type { CalculatorLibrary } from './chat-tools'

test('only an explicit match ends a page check with the saved hint in one call', async () => {
  for (const outcome of ['match', 'correct', 'unrelated', 'ask']) {
    let calls = 0
    const stream = async function* (request: Anthropic.MessageCreateParamsNonStreaming) {
      calls++
      const payload = JSON.stringify(request)
      assert.equal(payload.includes('report_page_mistake'), outcome !== 'ask')
      assert.equal(payload.includes('radius confusion'), outcome !== 'ask')
      assert.ok(!payload.includes('Draw a circle'))
      if (outcome !== 'match') yield outcome
      return (
        outcome === 'match'
          ? {
              stop_reason: 'tool_use',
              content: [
                {
                  type: 'tool_use',
                  name: 'report_page_mistake',
                  input: { feedback: 'Measure from the centre' },
                },
              ],
            }
          : { stop_reason: 'end_turn', content: [] }
      ) as Anthropic.Message
    }
    let text = ''
    for await (const event of streamAnswer({
      mode: outcome === 'ask' ? 'ask' : 'check',
      history: [{ role: 'user', content: 'My attempt' }],
      sources: [{ sourceType: 'page', sourceId: 'one', title: 'Orbit', text: 'Radius' }],
      mistakeNote: { mistake: 'radius confusion', hint: 'Draw a circle [first]' },
      userId: 'test',
      calculators: {} as CalculatorLibrary,
      stream: stream as never,
    }))
      if ('text' in event) text += event.text
    assert.equal(calls, 1)
    assert.equal(
      text.trim(),
      outcome === 'match' ? 'Measure from the centre\n\n> Draw a circle \\[first\\]' : outcome,
    )
  }
})
