import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ARTICLE_MAX_TOKENS, articleDraftRequest, parseArticleDraftResponse } from './article-draft'

const response = (input: unknown, stop_reason = 'tool_use') => ({
  stop_reason,
  content: [{ type: 'tool_use', input }],
})

test('parses a draft with text, formulas, and nullable formula metadata', () => {
  const draft = parseArticleDraftResponse(
    response({
      title: 'Natural environment',
      tags: ['ecology'],
      blocks: [
        { type: 'heading', text: 'Overview' },
        { type: 'paragraph', text: 'Environmental systems interact.' },
        { type: 'formula', latex: 'E = mc^2', label: null, description: null },
      ],
    }),
  )

  assert.equal(draft.title, 'Natural environment')
  assert.deepEqual(draft.tags, ['ecology'])
  assert.equal(draft.content.content?.length, 3)
  assert.deepEqual(draft.content.content?.[2], {
    type: 'formula',
    attrs: { latex: 'E = mc^2', label: null, description: null, pinned: false },
  })
})

test('reports the failing field path for malformed tool output', () => {
  assert.throws(
    () =>
      parseArticleDraftResponse(
        response({ title: 'Bad draft', tags: [], blocks: [{ type: 'paragraph', text: '' }] }),
      ),
    (error: unknown) =>
      error instanceof Error &&
      'status' in error &&
      error.status === 502 &&
      error.message.includes('blocks.0.text'),
  )
})

test('reports output truncation separately from invalid tool output', () => {
  assert.throws(
    () => parseArticleDraftResponse(response({}, 'max_tokens')),
    (error: unknown) =>
      error instanceof Error &&
      'status' in error &&
      error.status === 502 &&
      error.message.includes('output limit'),
  )
})

test('rejects a response with no tool-use block', () => {
  assert.throws(
    () => parseArticleDraftResponse({ stop_reason: 'end_turn', content: [{ type: 'text' }] }),
    /did not return an article draft/,
  )
})

test('asks for the draft tool by name, unforced, with room for a long lecture', () => {
  const request = articleDraftRequest('lecture.pdf', 'Kepler')
  assert.equal(request.max_tokens, ARTICLE_MAX_TOKENS)
  assert.ok(ARTICLE_MAX_TOKENS >= 32_000)
  // Forcing a tool ("tool" or "any") is a 400 on current models: the prompt names it instead.
  assert.deepEqual(request.tool_choice, { type: 'auto' })
  assert.match(String(request.messages[0]?.content), /with the create_article_draft tool/)
  assert.match(String(request.messages[0]?.content), /an article, not a transcript/)
})

test('accepts the many blocks of a long lecture', () => {
  const blocks = Array.from({ length: 300 }, (_, i) =>
    i % 3 === 0 ? { type: 'heading', text: `Part ${i}` } : { type: 'paragraph', text: `Point ${i}.` },
  )
  const draft = parseArticleDraftResponse(response({ title: 'Long lecture', tags: [], blocks }))
  assert.equal(draft.content.content.length, 300)
})
