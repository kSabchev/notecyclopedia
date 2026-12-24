import type Anthropic from '@anthropic-ai/sdk'
import { type DocJSON, inlineContent, pageLink, tidyLatex } from '@nc/doc'
import { type AiUsage, type Locale, type PageType, notesLanguage } from '@nc/shared'
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../db'
import { callTool, fromSchema } from './ai-tool'
import { UsageMeter, createMessage } from './claude-client'
import { topicHubPrompt } from './prompts'
import { retrieve } from './retrieval'
import { anyTermQuery } from './search-query'
import { otherLanguageQuery } from './search-words'

/** A section (term) or page of the course that a topic hub may link to. */
export interface HubTarget {
  pageId: string
  /** The heading on the page; null for the whole page. */
  nodeId: string | null
  label: string
  pageTitle: string
  pageType: PageType
  lectureNumber: number | null
}

/** Sections and pages of a course about a topic: terms matching it, then lectures and example problems. */
export async function hubTargets(
  courseId: string,
  topic: string,
  /** The topic's words in the notes' other language, as a tsquery. */
  translated: string | null = null,
): Promise<HubTarget[]> {
  const terms = [anyTermQuery(topic), translated].filter(Boolean).join(' | ')
  if (!terms) return []
  type Row = {
    page_id: string
    node_id: string | null
    label: string
    page_title: string
    page_type: PageType
    lecture_number: number | null
  }
  const result = await db.execute<Row>(sql`
    SELECT page_id, node_id, label, page_title, page_type, lecture_number FROM (
      (SELECT t.page_id, t.node_id, t.text AS label, p.title AS page_title, p.type AS page_type,
              p.lecture_number,
              ts_rank(to_tsvector('simple', t.text || ' ' || p.title), to_tsquery('simple', ${terms})) + 1 AS rank
         FROM terms t JOIN pages p ON p.id = t.page_id
        WHERE p.course_id = ${courseId} AND p.ai_visible AND p.type <> 'theory'
          AND to_tsvector('simple', t.text || ' ' || p.title) @@ to_tsquery('simple', ${terms}))
      UNION ALL
      (SELECT p.id, NULL, p.title, p.title, p.type, p.lecture_number,
              ts_rank(p.search_vector, to_tsquery('simple', ${terms}))
         FROM pages p
        WHERE p.course_id = ${courseId} AND p.ai_visible AND p.type IN ('lecture', 'seminar')
          AND p.search_vector @@ to_tsquery('simple', ${terms}))
    ) found
    ORDER BY rank DESC
    LIMIT 25`)
  return result.rows.map((r) => ({
    pageId: r.page_id,
    nodeId: r.node_id,
    label: r.label,
    pageTitle: r.page_title,
    pageType: r.page_type,
    lectureNumber: r.lecture_number,
  }))
}

const draftSchema = z.object({
  overview: z.string().trim().min(1).max(6000),
  formulasHeading: z.string().trim().min(1).max(100),
  formulas: z
    .array(z.object({ latex: z.string().trim().min(1).max(2000), description: z.string().trim().max(300) }))
    .max(12),
  coveredHeading: z.string().trim().min(1).max(100),
  covered: z.array(z.object({ ref: z.string().regex(/^R\d+$/), note: z.string().trim().max(300) })).max(25),
})
type Draft = z.infer<typeof draftSchema>

const hubTool: Anthropic.Tool = {
  name: 'draft_topic_hub',
  description: 'Return the topic hub: an overview, its key formulas, and where the course covers it.',
  input_schema: {
    type: 'object',
    required: ['overview', 'formulasHeading', 'formulas', 'coveredHeading', 'covered'],
    properties: {
      overview: {
        type: 'string',
        description:
          'One to three short paragraphs separated by blank lines: what the topic is, the key ideas and when they apply. Plain text without LaTeX; equations go in formulas.',
      },
      formulasHeading: { type: 'string', description: 'Heading for the formulas, e.g. "Key formulas"' },
      formulas: {
        type: 'array',
        items: {
          type: 'object',
          required: ['latex', 'description'],
          properties: {
            latex: { type: 'string' },
            description: { type: 'string', description: 'What it gives, with its symbols' },
          },
        },
      },
      coveredHeading: { type: 'string', description: 'Heading for the links, e.g. "Where it is covered"' },
      covered: {
        type: 'array',
        description: 'The relevant targets from the list, most useful first, each with why to read it',
        items: {
          type: 'object',
          required: ['ref', 'note'],
          properties: {
            ref: { type: 'string', description: 'A target ref from the list, e.g. "R3"' },
            note: { type: 'string', description: 'A few words: what it covers' },
          },
        },
      },
    },
  },
}

const text = (t: string) => ({ type: 'text', text: t })

/** A link to a section names its page, e.g. "Bi-elliptic transfer (Orbital manoeuvres)". */
const context = (target: HubTarget) => (target.nodeId ? ` (${target.pageTitle})` : '')

/**
 * The hub as a page document: the overview, the formulas, and a list of links to the chosen targets. Links
 * are built here from the target list, so they always point at existing pages and sections; unknown refs
 * are dropped.
 */
export function hubDocument(draft: Draft, targets: HubTarget[]): DocJSON {
  const content: unknown[] = draft.overview
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => ({ type: 'paragraph', content: inlineContent(p, { markdown: true }) }))
  if (draft.formulas.length)
    content.push(
      { type: 'heading', attrs: { level: 2 }, content: [text(draft.formulasHeading)] },
      ...draft.formulas.map((f) => ({
        type: 'formula',
        attrs: { latex: tidyLatex(f.latex), label: null, description: f.description || null, pinned: false },
      })),
    )
  const seen = new Set<string>()
  const items = draft.covered.flatMap(({ ref, note }) => {
    const target = targets[Number(ref.slice(1)) - 1]
    if (!target || seen.has(ref)) return []
    seen.add(ref)
    return [
      {
        type: 'listItem',
        content: [
          {
            type: 'paragraph',
            content: [
              {
                type: 'text',
                text: target.label,
                marks: [{ type: 'link', attrs: { href: pageLink(target.pageId, target.nodeId) } }],
              },
              text(`${context(target)}${note ? ` — ${note}` : ''}`),
            ],
          },
        ],
      },
    ]
  })
  if (items.length)
    content.push(
      { type: 'heading', attrs: { level: 2 }, content: [text(draft.coveredHeading)] },
      { type: 'bulletList', content: items },
    )
  return { type: 'doc', content }
}

/**
 * Draft a topic hub for a course: Claude summarises the topic from the course's notes and picks, from a
 * numbered list of matching sections and pages, where it is covered. Nothing is saved.
 */
export async function generateTopicHub(
  courseId: string,
  topic: string,
  userId: string,
  /** The reader's interface language: the fallback when the notes are too short to tell. */
  locale: Locale = 'en',
  create: typeof createMessage = createMessage,
): Promise<{ content: DocJSON; targets: number; usage: AiUsage | null }> {
  const meter = new UsageMeter()
  // Once for both searches.
  const translated = await otherLanguageQuery(topic, [courseId], { userId, create, meter })
  const [targets, sources] = await Promise.all([
    hubTargets(courseId, topic, translated),
    retrieve(topic, userId, { courseIds: [courseId], limit: 8, translated }),
  ])
  const list = targets
    .map((t, i) => {
      const kind = t.nodeId ? `section of ${t.pageType} "${t.pageTitle}"` : `${t.pageType} page`
      const lecture = t.lectureNumber !== null ? `, lecture ${t.lectureNumber}` : ''
      return `R${i + 1}: "${t.label}" (${kind}${lecture})`
    })
    .join('\n')
  const excerpts = sources.map((s) => `<excerpt from="${s.title.replace(/"/g, "'")}">\n${s.text}\n</excerpt>`)
  const { value, usage } = await callTool({
    feature: 'topic-hub',
    userId,
    create,
    meter,
    tool: hubTool,
    maxTokens: 16000,
    prompt: topicHubPrompt({
      topic,
      language: notesLanguage(`${topic} ${sources.map((s) => s.text).join(' ')}`, locale),
      targets: list,
      excerpts: excerpts.join('\n'),
    }),
    parse: fromSchema(draftSchema),
    messages: {
      cutOff: 'The topic hub was cut off at the AI output limit. Try again.',
      invalid: 'The AI returned an invalid topic hub. Try again.',
    },
  })
  return { content: hubDocument(value, targets), targets: targets.length, usage }
}
