import type Anthropic from '@anthropic-ai/sdk'
import { inlineContent, tidyLatex } from '@nc/shared'
import { z } from 'zod'
import { HttpError } from '../http'
import { invalidAnswer } from './ai-tool'
import { createMessage, modelFor } from './claude-client'
import type { ClaudeUsage } from './claude-usage'
import { articleDraftPrompt } from './prompts'

/**
 * Room for the article of a long lecture. Drafts used to stop at 8,192 output tokens: about half the input, so a
 * 25-page lecture ran out (the same file failed again on every retry). Streamed, since a request this large must be.
 */
export const ARTICLE_MAX_TOKENS = 32_000
const MAX_BLOCKS = 400

/** Up to this many characters a source is drafted in one request; longer ones are drafted in parts. */
export const ONE_ARTICLE_CHARS = 60_000
/** About how long each part is: its article stays well inside `ARTICLE_MAX_TOKENS`. */
export const ARTICLE_PART_CHARS = 40_000
/** Longer sources are refused: more parts would cost too much in one go. */
export const ARTICLE_MAX_PARTS = 8

/**
 * Cut a long source into about equal parts of at most about `ARTICLE_PART_CHARS`, each ending at a paragraph break,
 * else a line break, else a sentence end, near its target. One part when it fits in one request. Deterministic, so
 * the plan the user accepts and the parts later drafted one by one are the same.
 */
export function articleParts(text: string): string[] {
  if (text.length <= ONE_ARTICLE_CHARS) return [text]
  const count = Math.ceil(text.length / ARTICLE_PART_CHARS)
  const size = text.length / count
  const parts: string[] = []
  let start = 0
  for (let i = 1; i < count; i++) {
    const target = Math.round(i * size)
    const window = text.slice(Math.max(start + 1, target - Math.round(size / 4)), target)
    const offset = target - window.length
    const cut = [/\n\s*\n/g, /\n/g, /[.!?]\s/g]
      .map((re) => [...window.matchAll(re)].pop())
      .find((m) => m !== undefined)
    const end = cut?.index !== undefined ? offset + cut.index + cut[0].length : target
    parts.push(text.slice(start, end))
    start = end
  }
  parts.push(text.slice(start))
  return parts
}

/**
 * What drafting a source costs, before it runs: the parts, and dollars from the configured prices. Measured on a
 * 120,000-character PDF guide in 3 parts: the source, JSON-encoded, took about 2.3 characters a token in, plus about
 * 1,000 tokens of instructions a part, and the article about 4.2 characters of the source a token out ($0.39).
 */
export function articlePlan(text: string, priceOf: (model: string, usage: ClaudeUsage) => string | null) {
  const parts = articleParts(text)
  const inputTokens = Math.round(text.length / 2.3) + parts.length * 1000
  const outputTokens = Math.round(text.length / 4.2)
  const estimateUsd = Number(
    priceOf(modelFor('article-draft'), { input_tokens: inputTokens, output_tokens: outputTokens }) ?? 0,
  )
  return { parts: parts.length, chars: text.length, maxParts: ARTICLE_MAX_PARTS, estimateUsd }
}

const articleDraftSchema = z.object({
  title: z.string().trim().min(1).max(200),
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  blocks: z
    .array(
      z.discriminatedUnion('type', [
        z.object({ type: z.literal('heading'), text: z.string().trim().min(1).max(1000) }),
        z.object({ type: z.literal('paragraph'), text: z.string().trim().min(1).max(10_000) }),
        z.object({
          type: z.literal('formula'),
          latex: z.string().trim().min(1).max(2000),
          label: z.string().trim().max(100).nullable().optional(),
          description: z.string().trim().max(500).nullable().optional(),
        }),
      ]),
    )
    .min(1)
    .max(MAX_BLOCKS),
})

export function parseArticleDraftResponse(response: {
  stop_reason: string | null
  content: Array<{ type: string; input?: unknown }>
}) {
  if (response.stop_reason === 'max_tokens')
    throw new HttpError(
      502,
      'The article draft exceeded the AI output limit. The source is too long for one article: split it into parts and make an article from each.',
    )
  const block = response.content.find((item) => item.type === 'tool_use')
  if (!block || block.type !== 'tool_use') throw new HttpError(502, 'The AI did not return an article draft')

  const parsed = articleDraftSchema.safeParse(block.input)
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 3)
      .map(({ code, path }) => `${path.join('.') || 'draft'} (${code})`)
      .join(', ')
    invalidAnswer(
      '[article-draft] Invalid response shape:',
      parsed.error,
      `The AI returned an invalid article draft: ${details}`,
    )
  }

  return {
    title: parsed.data.title,
    tags: parsed.data.tags,
    content: {
      type: 'doc' as const,
      content: parsed.data.blocks.map((item) => {
        if (item.type === 'formula')
          return {
            type: 'formula',
            attrs: {
              latex: tidyLatex(item.latex),
              label: item.label || null,
              description: item.description || null,
              pinned: false,
            },
          }
        if (item.type === 'heading')
          return {
            type: 'heading',
            attrs: { level: 2 },
            content: inlineContent(item.text),
          }
        // Inline $…$ becomes math, not dollar signs on the page.
        return { type: 'paragraph', content: inlineContent(item.text, { markdown: true }) }
      }),
    },
  }
}

const articleDraftTool: Anthropic.Tool = {
  name: 'create_article_draft',
  description: 'Create an editable wiki article draft based only on the supplied source document.',
  input_schema: {
    type: 'object',
    required: ['title', 'tags', 'blocks'],
    properties: {
      title: { type: 'string', description: 'A concise article title' },
      tags: { type: 'array', items: { type: 'string' } },
      blocks: {
        type: 'array',
        items: {
          type: 'object',
          required: ['type'],
          properties: {
            type: { type: 'string', enum: ['heading', 'paragraph', 'formula'] },
            text: { type: 'string', description: 'Text for a heading or paragraph block' },
            latex: { type: 'string', description: 'LaTeX for a formula block' },
            label: { type: 'string' },
            description: { type: 'string' },
          },
        },
      },
    },
  },
}

/** The request for a draft: the whole source in, one forced tool call out. */
export function articleDraftRequest(
  sourceName: string,
  sourceText: string,
  part?: ArticlePart,
): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model: modelFor('article-draft'),
    max_tokens: ARTICLE_MAX_TOKENS,
    tools: [articleDraftTool],
    // The draft is the tool call, asked for by name in the prompt. Not forced: current models (Sonnet 5.5, Opus 5.5)
    // reject tool_choice "tool" and "any" with a 400.
    tool_choice: { type: 'auto' },
    messages: [{ role: 'user', content: articleDraftPrompt({ sourceName, sourceText, part }) }],
  }
}

/** One part of a long source: which, of how many, and the headings the earlier parts wrote. */
export type ArticlePart = { index: number; count: number; earlierHeadings: string[] }

export async function generateArticleDraft(
  sourceName: string,
  sourceText: string,
  userId: string,
  /** The Claude call; replaced in tests and evals. */
  create: typeof createMessage = createMessage,
  part?: ArticlePart,
) {
  const response = await create(articleDraftRequest(sourceName, sourceText, part), {
    operation: 'article-draft',
    userId,
    stream: true,
  })
  return parseArticleDraftResponse(response)
}
