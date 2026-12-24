import type Anthropic from '@anthropic-ai/sdk'
import { type SQL, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { env } from '../env'
import { errorFields, log } from '../log'
import { callTool, fromSchema } from './ai-tool'
import { type UsageMeter, aiConfigured, type createMessage } from './claude-client'
import { searchWordsPrompt } from './prompts'
import { anyTermQuery } from './search-query'

/**
 * Search words in the notes' other language. Keyword search cannot match a Bulgarian question to an English lecture, so
 * when the notes searched hold the other language, a small model gives the words to look for there. With embeddings
 * (`VOYAGE_API_KEY`) this is not needed: they match across languages.
 */

type Language = 'English' | 'Bulgarian'

/** The language a question is not in; null with too few letters to tell. Terms in Latin letters do not make it English. */
export function otherLanguage(question: string): Language | null {
  const cyrillic = question.match(/[Ѐ-ӿ]/g)?.length ?? 0
  const latin = question.match(/[A-Za-z]/g)?.length ?? 0
  if (cyrillic + latin < 3) return null
  return cyrillic >= latin * 0.25 ? 'English' : 'Bulgarian'
}

export const idArray = (ids: string[]): SQL =>
  sql`ARRAY[${sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  )}]::uuid[]`

/** Chunks of these courses that AI may read. They can outlive a visibility change, so the current source decides. */
export const readableChunks = (
  courseIds: string[],
): SQL => sql`chunks.course_id = ANY(${idArray(courseIds)}) AND (
    (chunks.source_type = 'page' AND EXISTS (
      SELECT 1 FROM pages p
      WHERE p.id = chunks.source_id AND p.course_id = chunks.course_id AND p.ai_visible
    )) OR
    (chunks.source_type = 'file' AND EXISTS (
      SELECT 1 FROM files f
      LEFT JOIN pages p ON p.id = f.page_id AND p.course_id = f.course_id
      WHERE f.id = chunks.source_id AND f.course_id = chunks.course_id
        AND (f.page_id IS NULL OR p.ai_visible)
    ))
  )`

async function notesHold(language: Language, courseIds: string[]): Promise<boolean> {
  // English is four words in a row without Cyrillic: a formula or a name alone is not a text to search.
  const written =
    language === 'Bulgarian'
      ? sql`chunks.text ~ '[Ѐ-ӿ]{4}'`
      : sql`chunks.text !~ '[Ѐ-ӿ]{4}' AND chunks.text ~ '([A-Za-z]{2,}[[:space:],]+){4}'`
  const found = await db.execute(
    sql`SELECT 1 FROM chunks WHERE ${readableChunks(courseIds)} AND ${written} LIMIT 1`,
  )
  return found.rows.length > 0
}

const wordsTool: Anthropic.Tool = {
  name: 'search_words',
  description: 'Return the words to search the notes for.',
  input_schema: {
    type: 'object',
    required: ['words'],
    properties: {
      words: { type: 'array', items: { type: 'string' }, description: 'Single words, most specific first' },
    },
  },
}
const wordsSchema = z.object({ words: z.array(z.string().max(100)).min(1).max(40) })

export interface SearchCall {
  userId: string
  /** Adds the cost to the answer the search is for. */
  meter?: UsageMeter
  /** The Claude call; replaced in tests. */
  create?: typeof createMessage
}

/**
 * A `to_tsquery` string of the question's search words in the other language, or null when the notes have none of it.
 * The search still works without them, so a failure (or a spent budget) is logged and gives null.
 */
export async function otherLanguageQuery(
  question: string,
  courseIds: string[],
  call: SearchCall,
): Promise<string | null> {
  if (env.voyageKey || !(call.create || aiConfigured()) || !courseIds.length) return null
  const language = otherLanguage(question)
  if (!language || !(await notesHold(language, courseIds))) return null
  try {
    const { value } = await callTool({
      feature: 'search-words',
      userId: call.userId,
      tool: wordsTool,
      prompt: searchWordsPrompt({ language, question: question.slice(0, 1500) }),
      maxTokens: 1000,
      parse: fromSchema(wordsSchema),
      retries: 0,
      meter: call.meter,
      create: call.create,
    })
    return anyTermQuery(value.words.join(' '), { maxTerms: 24, beginnings: true })
  } catch (error) {
    log.warn('searched in one language only', errorFields(error))
    return null
  }
}
