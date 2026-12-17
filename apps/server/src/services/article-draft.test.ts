import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  ARTICLE_MAX_PARTS,
  ARTICLE_MAX_TOKENS,
  ARTICLE_PART_CHARS,
  ONE_ARTICLE_CHARS,
  articleDraftRequest,
  articleParts,
  articlePlan,
  parseArticleDraftResponse,
} from './article-draft'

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

test('a source that fits one request is one part', () => {
  assert.deepEqual(articleParts('short'), ['short'])
  const fits = 'x'.repeat(ONE_ARTICLE_CHARS)
  assert.equal(articleParts(fits).length, 1)
})

test('a long source is cut into about equal parts at paragraph breaks, losing nothing', () => {
  const paragraph = `${'A sentence about orbits. '.repeat(40)}\n\n`
  const text = paragraph.repeat(Math.ceil(150_000 / paragraph.length))
  const parts = articleParts(text)
  assert.equal(parts.length, Math.ceil(text.length / ARTICLE_PART_CHARS))
  assert.equal(parts.join(''), text)
  for (const p of parts.slice(0, -1)) {
    assert.ok(p.endsWith('\n\n'), 'ends at a paragraph break')
    assert.ok(p.length <= ARTICLE_PART_CHARS + 1000)
  }
  assert.deepEqual(articleParts(text), parts, 'the same parts every time')
})

test('a source with no breaks is still cut, at sentence ends or exactly', () => {
  const sentences = 'Orbit. '.repeat(20_000)
  const parts = articleParts(sentences)
  assert.equal(parts.join(''), sentences)
  for (const p of parts.slice(0, -1)) assert.ok(p.endsWith('. '))
  const none = 'x'.repeat(130_000)
  assert.equal(articleParts(none).join(''), none)
  assert.ok(articleParts(none).length > 1)
})

test('the plan counts the parts and prices them with the configured model', () => {
  const seen: string[] = []
  const plan = articlePlan('word '.repeat(30_000), (model, usage) => {
    seen.push(model)
    assert.ok(usage.input_tokens > usage.output_tokens)
    return '0.25'
  })
  assert.equal(plan.parts, 4)
  assert.equal(plan.estimateUsd, 0.25)
  assert.equal(plan.maxParts, ARTICLE_MAX_PARTS)
  assert.equal(seen.length, 1)
})

test('a part asks for only its own section, and later parts continue the earlier headings', () => {
  const first = articleDraftRequest('long.pdf', 'part one', { index: 0, count: 3, earlierHeadings: [] })
  const firstPrompt = String(first.messages[0]?.content)
  assert.match(firstPrompt, /part 1 of 3/)
  assert.match(firstPrompt, /short introduction/)
  const later = articleDraftRequest('long.pdf', 'part two', {
    index: 1,
    count: 3,
    earlierHeadings: ['Keplerâ€™s laws'],
  })
  const laterPrompt = String(later.messages[0]?.content)
  assert.match(laterPrompt, /part 2 of 3/)
  assert.match(laterPrompt, /no new introduction/)
  assert.ok(laterPrompt.includes('Keplerâ€™s laws'))
  assert.doesNotMatch(String(articleDraftRequest('x.pdf', 'all').messages[0]?.content), /consecutive parts/)
})
