import { createHash } from 'node:crypto'
import type Anthropic from '@anthropic-ai/sdk'
import { type AiUsage, type Locale, type SummaryScope, notesLanguage } from '@nc/shared'
import { z } from 'zod'
import { callTool, fromSchema } from './ai-tool'
import { createMessage } from './claude-client'
import { overviewSummaryPrompt } from './prompts'

/** Identifies the text a summary was made from: when it changes, the summary is outdated. */
export const fingerprint = (source: string) => createHash('sha256').update(source).digest('hex')

const summarySchema = z.object({
  gist: z.string().trim().min(1).max(600),
  points: z.array(z.string().trim().min(1).max(400)).min(1).max(7),
})

const summaryTool: Anthropic.Tool = {
  name: 'save_summary',
  description: 'Return the summary: the gist and the points most worth remembering.',
  input_schema: {
    type: 'object',
    required: ['gist', 'points'],
    properties: {
      gist: { type: 'string', description: 'One or two sentences: what it is about' },
      points: {
        type: 'array',
        description: '3 to 7 points to remember, most important first, each a short sentence',
        items: { type: 'string' },
      },
    },
  },
}

/**
 * Summarise a lecture or the course from the outline of its notes (`summarySource`), on a cheap model
 * (feature 'overview-summary'). Nothing is saved here.
 */
export async function generateSummary(
  outline: string,
  scope: SummaryScope,
  userId: string,
  /** The reader's interface language: the fallback when the notes are too short to tell. */
  locale: Locale = 'en',
  create: typeof createMessage = createMessage,
): Promise<{ gist: string; points: string[]; usage: AiUsage | null }> {
  const { value, usage } = await callTool({
    feature: 'overview-summary',
    userId,
    create,
    tool: summaryTool,
    maxTokens: 1500,
    prompt: overviewSummaryPrompt({
      of:
        scope === 'course'
          ? 'this course'
          : scope === null
            ? 'the pages of this course outside its lectures'
            : `lecture ${scope} of this course`,
      language: notesLanguage(outline, locale),
      outline,
    }),
    parse: fromSchema(summarySchema),
    messages: {
      cutOff: 'The summary was cut off at the AI output limit. Try again.',
      invalid: 'The AI returned an invalid summary. Try again.',
    },
  })
  return { ...value, usage }
}
