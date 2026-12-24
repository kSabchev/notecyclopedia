import type { AiCitation } from '@nc/shared'
import { sql } from 'drizzle-orm'
import { memberCourseIds } from '../access'
import { db } from '../db'
import { embed } from './embeddings'
import { anyTermQuery } from './search-query'
import { type SearchCall, otherLanguageQuery, readableChunks } from './search-words'

export interface RetrievedChunk extends AiCitation {
  text: string
}

/**
 * Hybrid retrieval: keyword search on any query term (works for Bulgarian and English via the 'simple' config), the
 * same for the question's words in the notes' other language (search-words.ts), and vector search when embeddings are
 * configured, merged with reciprocal-rank fusion.
 */
export async function retrieve(
  query: string,
  userId: string,
  opts: {
    courseIds?: string[]
    limit?: number
    /** The words in the other language when the caller already has them (`otherLanguageQuery`). */
    translated?: string | null
  } & Omit<SearchCall, 'userId'> = {},
): Promise<RetrievedChunk[]> {
  const allowed = await memberCourseIds(userId)
  const courseIds = opts.courseIds?.length ? opts.courseIds.filter((c) => allowed.includes(c)) : allowed
  if (!courseIds.length || !query.trim()) return []
  const limit = opts.limit ?? 8

  // Checked before either ranking limit.
  const eligible = readableChunks(courseIds)
  type Row = { id: string; source_type: 'page' | 'file'; source_id: string; text: string }
  const byWords = async (terms: string | null) =>
    terms
      ? (
          await db.execute<Row>(sql`
    SELECT id, source_type, source_id, text FROM chunks
    WHERE ${eligible}
      AND to_tsvector('simple', text) @@ to_tsquery('simple', ${terms})
    ORDER BY ts_rank(to_tsvector('simple', text), to_tsquery('simple', ${terms})) DESC
    LIMIT ${limit * 2}`)
        ).rows
      : []
  const translated =
    opts.translated !== undefined
      ? opts.translated
      : await otherLanguageQuery(query, courseIds, { userId, meter: opts.meter, create: opts.create })
  const [keyword, otherWords] = await Promise.all([byWords(anyTermQuery(query)), byWords(translated)])

  let semantic: Row[] = []
  const qv = await embed([query], 'query').catch(() => null)
  if (qv?.[0]) {
    const vec = `[${qv[0].join(',')}]`
    const r = await db.execute<Row>(sql`
      SELECT id, source_type, source_id, text FROM chunks
      WHERE ${eligible} AND embedding IS NOT NULL
      ORDER BY embedding <=> ${vec}::vector
      LIMIT ${limit * 2}`)
    semantic = r.rows
  }

  const score = new Map<string, { row: Row; s: number }>()
  for (const list of [keyword, otherWords, semantic]) {
    list.forEach((row, i) => {
      const cur = score.get(row.id) ?? { row, s: 0 }
      cur.s += 1 / (60 + i)
      score.set(row.id, cur)
    })
  }
  const top = [...score.values()]
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map((x) => x.row)
  if (!top.length) return []

  const titles = await db.execute<{ id: string; title: string }>(sql`
    SELECT id, title FROM pages WHERE id = ANY(${sql`ARRAY[${sql.join(
      top.map((t) => sql`${t.source_id}`),
      sql`, `,
    )}]::uuid[]`})
    UNION ALL
    SELECT id, name AS title FROM files WHERE id = ANY(${sql`ARRAY[${sql.join(
      top.map((t) => sql`${t.source_id}`),
      sql`, `,
    )}]::uuid[]`})`)
  const titleOf = new Map(titles.rows.map((t) => [t.id, t.title]))
  return top.map((t) => ({
    sourceType: t.source_type,
    sourceId: t.source_id,
    title: titleOf.get(t.source_id) ?? 'Untitled',
    text: t.text,
  }))
}
