import { createHash } from 'node:crypto'
import type Anthropic from '@anthropic-ai/sdk'
import { type DocJSON, extractTerms, sectionOf } from '@nc/doc'
import {
  type AiUsage,
  type LectureQuiz,
  type Locale,
  type QuizFilter,
  type QuizQuestion,
  type QuizRating,
  type QuizStats,
  docToText,
  notesLanguage,
} from '@nc/shared'
import { localDate } from '@nc/study'
import { and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { memberCourseIds } from '../../access'
import { db, schema } from '../../db'
import { HttpError, notFound } from '../../http'
import { callTool, fromSchema } from '../ai-tool'
import { createMessage } from '../claude-client'
import { lectureQuizPrompt } from '../prompts'
import { syncCourseQuestions } from './course-questions'

/**
 * Lecture quizzes with a question bank: questions are saved, so practising again shows saved ones first at no cost,
 * and new ones are asked about the sections asked about least, with the earlier questions shown to Claude so it
 * asks something different.
 */

/** A part of a lecture a question can be about: a top-level heading of one of its pages, or a page without any. */
export interface QuizSection {
  pageId: string
  pageTitle: string
  nodeId: string | null
  label: string
  text: string
}

/** A section's text: under a heading (with its subsections), or the whole page for null. */
export function sectionText(content: DocJSON, nodeId: string | null): string {
  return docToText(nodeId ? sectionOf(content, nodeId) : content).trim()
}

/** A fingerprint of a section's text, kept with a question to tell when its notes changed. */
export const sectionHash = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 32)

/** The sections of a lecture's pages, in order: each page split at its top heading level. */
export function quizSections(pages: { id: string; title: string; content: DocJSON }[]): QuizSection[] {
  return pages.flatMap((p): QuizSection[] => {
    const base = { pageId: p.id, pageTitle: p.title }
    const terms = extractTerms(p.content)
    const top = Math.min(...terms.map((t) => t.level))
    const headings = terms.filter((t) => t.level === top)
    const sections = headings.length
      ? headings.map((h) => ({
          ...base,
          nodeId: h.nodeId,
          label: h.text,
          text: sectionText(p.content, h.nodeId),
        }))
      : [{ ...base, nodeId: null, label: p.title, text: sectionText(p.content, null) }]
    // A heading with nothing under it has nothing to ask about.
    return sections.filter((s) =>
      (s.nodeId && s.text.startsWith(s.label) ? s.text.slice(s.label.length) : s.text).trim(),
    )
  })
}

const sectionKey = (s: { pageId: string; nodeId: string | null }) => `${s.pageId}#${s.nodeId ?? ''}`

/** How many sections one quiz is about, and how much of each Claude reads. */
export const QUIZ_SECTIONS = 3
export const QUIZ_SECTION_CHARS = 6000

/**
 * The sections for new questions: those with the fewest saved questions, at random among equals (so the same
 * lecture gives different quizzes), back in lecture order.
 */
export function pickSections(
  sections: QuizSection[],
  asked: { pageId: string; nodeId: string | null }[],
  random: () => number = Math.random,
  count = QUIZ_SECTIONS,
): QuizSection[] {
  const times = new Map<string, number>()
  for (const a of asked) times.set(sectionKey(a), (times.get(sectionKey(a)) ?? 0) + 1)
  const ranked = sections
    .map((s, i) => ({ s, i, n: times.get(sectionKey(s)) ?? 0, r: random() }))
    .sort((a, b) => a.n - b.n || a.r - b.r)
    .slice(0, count)
  return ranked.sort((a, b) => a.i - b.i).map(({ s }) => s)
}

/** Questions in one practice round. */
export const PRACTICE_SIZE = 5
/**
 * How long a question marked "Got it" stays away, in days: longer each time it is marked "Got it" again after being
 * shown again, up to the last. "Not yet" starts over.
 */
export const GOT_IT_RESTS_DAYS = [3, 7, 14, 30] as const
export const gotItRestDays = (gotCount: number) =>
  GOT_IT_RESTS_DAYS[Math.min(Math.max(gotCount, 1), GOT_IT_RESTS_DAYS.length) - 1] as number
/** SQL: a question marked "Got it" whose rest, by how often it was known, has ended by `now`. */
export function restEnded(now: Date) {
  const q = schema.quizQuestions
  const restDays = sql.raw(
    `CASE ${GOT_IT_RESTS_DAYS.slice(0, -1)
      .map((days, i) => `WHEN got_count <= ${i + 1} THEN ${days}`)
      .join(' ')} ELSE ${GOT_IT_RESTS_DAYS.at(-1)} END`,
  )
  return sql`${q.ratedAt} < ${now.toISOString()}::timestamp - make_interval(days => ${restDays})`
}
/** Earlier questions on the chosen sections that Claude is shown. */
const EARLIER_SHOWN = 15

const quizTool: Anthropic.Tool = {
  name: 'lecture_quiz',
  description: 'Return three to five short questions about the lecture notes, with answers.',
  input_schema: {
    type: 'object',
    required: ['questions'],
    properties: {
      questions: {
        type: 'array',
        items: {
          type: 'object',
          required: ['section', 'question', 'answer'],
          properties: {
            section: { type: 'string', description: 'The ref of the section it is about, such as S1' },
            question: { type: 'string', description: 'Markdown; LaTeX in $…$' },
            answer: { type: 'string', description: 'A short model answer; Markdown, LaTeX in $…$' },
          },
        },
      },
    },
  },
}
const quizSchema = z.object({
  questions: z
    .array(
      z.object({
        section: z.string().trim().max(20),
        question: z.string().trim().min(1).max(1000),
        answer: z.string().trim().min(1).max(3000),
      }),
    )
    .min(1)
    .max(PRACTICE_SIZE),
})

const questionColumns = {
  id: schema.quizQuestions.id,
  pageId: schema.quizQuestions.pageId,
  pageTitle: schema.pages.title,
  lectureNumber: schema.pages.lectureNumber,
  nodeId: schema.quizQuestions.nodeId,
  section: schema.quizQuestions.section,
  question: schema.quizQuestions.question,
  answer: schema.quizQuestions.answer,
  rating: schema.quizQuestions.rating,
  sectionHash: schema.quizQuestions.sectionHash,
  daily: sql<boolean>`${schema.quizQuestions.dailyQuestionId} IS NOT NULL`,
  courseQuestionId: schema.quizQuestions.courseQuestionId,
  createdAt: schema.quizQuestions.createdAt,
}
type QuestionRow = Omit<QuizQuestion, 'createdAt' | 'notesChanged'> & {
  createdAt: Date
  sectionHash: string | null
}

/**
 * Questions as sent, each saying whether its section's text has changed since it was made (by comparing
 * fingerprints; questions saved before fingerprints were kept never say so).
 */
async function toQuestions(rows: QuestionRow[]): Promise<QuizQuestion[]> {
  const pageIds = [...new Set(rows.filter((r) => r.sectionHash).map((r) => r.pageId))]
  const pages = pageIds.length
    ? await db
        .select({ id: schema.pages.id, content: schema.pages.content })
        .from(schema.pages)
        .where(inArray(schema.pages.id, pageIds))
    : []
  const contents = new Map(pages.map((p) => [p.id, p.content]))
  const current = new Map<string, string>()
  const hashOf = (pageId: string, nodeId: string | null) => {
    const key = sectionKey({ pageId, nodeId })
    let hash = current.get(key)
    if (hash === undefined) {
      const content = contents.get(pageId)
      hash = content ? sectionHash(sectionText(content, nodeId)) : ''
      current.set(key, hash)
    }
    return hash
  }
  return rows.map(({ sectionHash: kept, createdAt, ...r }) => ({
    ...r,
    notesChanged: !!kept && kept !== hashOf(r.pageId, r.nodeId),
    createdAt: createdAt.toISOString(),
  }))
}

/** The user's saved questions of a course, or of one of its lectures (their pages' course and number decide it). */
const ofLecture = (userId: string, courseId: string, lectureNumber: number | null) =>
  and(
    eq(schema.quizQuestions.userId, userId),
    eq(schema.pages.courseId, courseId),
    lectureNumber === null ? undefined : eq(schema.pages.lectureNumber, lectureNumber),
  )

/**
 * Saved questions to practise, of a lecture or (with null) of the whole course, at most {@link PRACTICE_SIZE}:
 * "Not yet" first, then never shown, then the ones shown longest ago. "Got it" ones rest for
 * {@link GOT_IT_RESTS_DAYS}, by how often they were known. They are marked as shown now.
 */
export async function practiceQuestions(
  userId: string,
  courseId: string,
  lectureNumber: number | null,
  now = new Date(),
): Promise<QuizQuestion[]> {
  await syncCourseQuestions(userId, [courseId])
  const q = schema.quizQuestions
  const rested = restEnded(now)
  const rows = await db
    .select(questionColumns)
    .from(q)
    .innerJoin(schema.pages, eq(schema.pages.id, q.pageId))
    .where(
      and(ofLecture(userId, courseId, lectureNumber), or(isNull(q.rating), eq(q.rating, 'missed'), rested)),
    )
    .orderBy(
      sql`CASE WHEN ${q.rating} = 'missed' THEN 0 WHEN ${q.servedAt} IS NULL THEN 1 ELSE 2 END`,
      sql`${q.servedAt} ASC NULLS FIRST`,
      asc(q.createdAt),
    )
    .limit(PRACTICE_SIZE)
  if (rows.length)
    await db
      .update(q)
      .set({ servedAt: now })
      .where(
        inArray(
          q.id,
          rows.map((r) => r.id),
        ),
      )
  return toQuestions(rows)
}

/** New questions about the lecture's least-asked sections, saved to the user's bank. */
export async function generateLectureQuiz(
  userId: string,
  courseId: string,
  lectureNumber: number,
  locale: Locale = 'en',
  create: typeof createMessage = createMessage,
  random: () => number = Math.random,
): Promise<LectureQuiz> {
  const pages = await db
    .select({ id: schema.pages.id, title: schema.pages.title, content: schema.pages.content })
    .from(schema.pages)
    .where(
      and(
        eq(schema.pages.courseId, courseId),
        eq(schema.pages.lectureNumber, lectureNumber),
        eq(schema.pages.aiVisible, true),
      ),
    )
    .orderBy(asc(schema.pages.sortOrder), asc(schema.pages.title))
  const sections = quizSections(pages)
  if (!sections.length)
    throw new HttpError(400, `Lecture ${lectureNumber} has no notes shared with AI to quiz you on.`)
  const asked = await db
    .select({
      pageId: schema.quizQuestions.pageId,
      nodeId: schema.quizQuestions.nodeId,
      question: schema.quizQuestions.question,
    })
    .from(schema.quizQuestions)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.quizQuestions.pageId))
    .where(ofLecture(userId, courseId, lectureNumber))
    .orderBy(desc(schema.quizQuestions.createdAt))
  const chosen = pickSections(sections, asked, random)
  const chosenKeys = new Set(chosen.map(sectionKey))
  const earlier = asked
    .filter((a) => chosenKeys.has(sectionKey(a)))
    .slice(0, EARLIER_SHOWN)
    .map((a) => `- ${a.question.replace(/\s+/g, ' ').slice(0, 300)}`)
  const written = await writeQuizQuestions({ lectureNumber, chosen, earlier, locale, userId, create })
  const now = new Date()
  const rows = written.questions.map(({ section: s, question, answer }) => ({
    userId,
    pageId: s.pageId,
    nodeId: s.nodeId,
    section: s.label,
    question,
    answer,
    sectionHash: sectionHash(s.text),
    servedAt: now,
  }))
  const saved = await db
    .insert(schema.quizQuestions)
    .values(rows)
    .returning({ id: schema.quizQuestions.id, createdAt: schema.quizQuestions.createdAt })
  const titles = new Map(chosen.map((s) => [s.pageId, s.pageTitle]))
  return {
    questions: rows.map((r, i) => ({
      id: saved[i]?.id as string,
      pageId: r.pageId,
      pageTitle: titles.get(r.pageId) ?? '',
      lectureNumber,
      nodeId: r.nodeId,
      section: r.section,
      question: r.question,
      answer: r.answer,
      rating: null,
      notesChanged: false,
      daily: false,
      courseQuestionId: null,
      createdAt: (saved[i]?.createdAt ?? now).toISOString(),
    })),
    fromBank: false,
    usage: written.usage,
  }
}

/**
 * The Claude call of a lecture quiz: three to five questions about the chosen sections, each assigned to its
 * section, with the earlier questions on them shown so it asks something new. Separate so evals can run it.
 */
export async function writeQuizQuestions(o: {
  lectureNumber: number
  chosen: QuizSection[]
  /** Earlier questions on these sections, as list lines. */
  earlier: string[]
  locale: Locale
  userId: string
  create: typeof createMessage
}): Promise<{
  questions: { section: QuizSection; question: string; answer: string }[]
  usage: AiUsage | null
}> {
  const { chosen } = o
  const notes = chosen
    .map((s, i) => {
      const where = s.nodeId ? `${s.pageTitle} › ${s.label}` : s.pageTitle
      return `<section ref="S${i + 1}" title=${JSON.stringify(where)}>\n${s.text.slice(0, QUIZ_SECTION_CHARS)}\n</section>`
    })
    .join('\n')
  const { value, usage } = await callTool({
    feature: 'quick-check',
    operation: 'lecture-quiz',
    userId: o.userId,
    create: o.create,
    tool: quizTool,
    maxTokens: 3000,
    prompt: lectureQuizPrompt({
      lecture: `lecture ${o.lectureNumber}`,
      language: notesLanguage(chosen.map((s) => s.text).join(' '), o.locale),
      earlier: o.earlier,
      notes,
    }),
    parse: fromSchema(quizSchema),
    messages: { invalid: 'The AI returned invalid questions. Try again.' },
  })
  return {
    questions: value.questions.map((q) => ({
      // A question without a valid ref belongs to the first section.
      section: chosen[Number(/^S(\d+)$/i.exec(q.section)?.[1] ?? 1) - 1] ?? (chosen[0] as QuizSection),
      question: q.question,
      answer: q.answer,
    })),
    usage,
  }
}

/** Mark how a saved question went (or clear it), and keep it as an attempt (see {@link recordAttempt}). */
export async function rateQuestion(
  id: string,
  userId: string,
  rating: QuizRating | null,
  now = new Date(),
  timeZone?: string | null,
) {
  const q = schema.quizQuestions
  // Known again since it was last shown: it rests longer. Marked again in the same round: no change.
  const again = sql`(${q.confirmedAt} IS NULL OR ${q.servedAt} > ${q.confirmedAt})`
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(q)
      .set({
        rating,
        ratedAt: rating ? now : null,
        ...(rating === 'missed' && { gotCount: 0, confirmedAt: null }),
        ...(rating === 'got' && {
          gotCount: sql`CASE WHEN ${again} THEN ${q.gotCount} + 1 ELSE GREATEST(${q.gotCount}, 1) END`,
          confirmedAt: sql`CASE WHEN ${again} THEN ${now.toISOString()}::timestamp ELSE ${q.confirmedAt} END`,
        }),
      })
      .where(and(eq(q.id, id), eq(q.userId, userId)))
      .returning({ id: q.id, pageId: q.pageId, servedAt: q.servedAt })
    if (!row) throw notFound('Question not found')
    await recordAttempt(tx, { ...row, userId }, rating, now, timeZone ?? undefined)
  })
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]

/**
 * One attempt per round: a rating since the question was last shown, on the same day in the student's time zone, is
 * the same attempt, so changing your mind replaces it and clearing the rating removes it. Otherwise a new attempt,
 * kept with the question's course.
 */
async function recordAttempt(
  tx: Tx,
  question: { id: string; pageId: string; servedAt: Date | null; userId: string },
  rating: QuizRating | null,
  now: Date,
  timeZone?: string,
) {
  const a = schema.quizAttempts
  const [latest] = await tx
    .select({ id: a.id, createdAt: a.createdAt })
    .from(a)
    .where(
      and(
        eq(a.questionId, question.id),
        eq(a.userId, question.userId),
        question.servedAt ? gte(a.createdAt, question.servedAt) : undefined,
      ),
    )
    .orderBy(desc(a.createdAt))
    .limit(1)
  const same =
    latest && localDate(latest.createdAt, timeZone) === localDate(now, timeZone) ? latest : undefined
  if (!rating) {
    if (same) await tx.delete(a).where(eq(a.id, same.id))
    return
  }
  if (same) {
    await tx.update(a).set({ rating }).where(eq(a.id, same.id))
    return
  }
  const [page] = await tx
    .select({ courseId: schema.pages.courseId })
    .from(schema.pages)
    .where(eq(schema.pages.id, question.pageId))
  if (!page) return
  await tx.insert(a).values({
    userId: question.userId,
    courseId: page.courseId,
    questionId: question.id,
    rating,
    createdAt: now,
  })
}

/** How many questions the user has saved per lecture of their courses, and how many to revisit. */
export async function quizStats(userId: string): Promise<QuizStats[]> {
  const courses = await memberCourseIds(userId)
  if (!courses.length) return []
  await syncCourseQuestions(userId, courses)
  const rows = await db
    .select({
      courseId: schema.pages.courseId,
      lectureNumber: schema.pages.lectureNumber,
      saved: sql<number>`count(*)::int`,
      toRevisit: sql<number>`(count(*) FILTER (WHERE ${schema.quizQuestions.rating} = 'missed'))::int`,
    })
    .from(schema.quizQuestions)
    .innerJoin(schema.pages, eq(schema.pages.id, schema.quizQuestions.pageId))
    .where(
      and(
        eq(schema.quizQuestions.userId, userId),
        inArray(schema.pages.courseId, courses),
        isNotNull(schema.pages.lectureNumber),
      ),
    )
    .groupBy(schema.pages.courseId, schema.pages.lectureNumber)
  return rows.map((r) => ({ ...r, lectureNumber: r.lectureNumber as number }))
}

/** How many saved questions one list shows at most. */
export const QUESTION_LIST_LIMIT = 500

/** The user's saved questions of a course (or one lecture), by lecture and newest first, filtered and searched. */
export async function listQuestions(
  userId: string,
  courseId: string,
  opts: { lectureNumber?: number | null; filter?: QuizFilter; query?: string } = {},
): Promise<QuizQuestion[]> {
  await syncCourseQuestions(userId, [courseId])
  const q = schema.quizQuestions
  const filter = opts.filter ?? 'all'
  const rated = filter === 'all' ? undefined : filter === 'unrated' ? isNull(q.rating) : eq(q.rating, filter)
  // A literal match: % and _ in the search are not wildcards.
  const text = opts.query?.trim()
  const like = text ? `%${text.replace(/[%_\\]/g, (m) => `\\${m}`)}%` : null
  const search = like
    ? or(
        ilike(q.question, like),
        ilike(q.answer, like),
        ilike(q.section, like),
        ilike(schema.pages.title, like),
      )
    : undefined
  const rows = await db
    .select(questionColumns)
    .from(q)
    .innerJoin(schema.pages, eq(schema.pages.id, q.pageId))
    .where(and(ofLecture(userId, courseId, opts.lectureNumber ?? null), rated, search))
    .orderBy(sql`${schema.pages.lectureNumber} ASC NULLS LAST`, desc(q.createdAt))
    .limit(QUESTION_LIST_LIMIT)
  return toQuestions(rows)
}

/** Delete one of the user's saved questions; a course question stays until its editors remove it. */
export async function deleteQuestion(id: string, userId: string) {
  const [shared] = await db
    .select({ id: schema.quizQuestions.id })
    .from(schema.quizQuestions)
    .where(
      and(
        eq(schema.quizQuestions.id, id),
        eq(schema.quizQuestions.userId, userId),
        isNotNull(schema.quizQuestions.courseQuestionId),
      ),
    )
  if (shared) throw new HttpError(409, 'This is a question of the course; its editors can remove it.')
  const [row] = await db
    .delete(schema.quizQuestions)
    .where(and(eq(schema.quizQuestions.id, id), eq(schema.quizQuestions.userId, userId)))
    .returning({ id: schema.quizQuestions.id })
  if (!row) throw notFound('Question not found')
}
