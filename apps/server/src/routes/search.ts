import type { SearchHit } from '@nc/shared'
import { sql } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { memberCourseIds } from '../access'
import { db } from '../db'
import { fromAiClient, me } from '../http'

export const search = Router()

search.get('/', async (req, res) => {
  const { q } = z.object({ q: z.string().trim().min(1).max(200) }).parse(req.query)
  const user = me(req)
  const ids = await memberCourseIds(user.id)
  const arr = ids.length
    ? sql`ARRAY[${sql.join(
        ids.map((i) => sql`${i}`),
        sql`, `,
      )}]::uuid[]`
    : sql`ARRAY[]::uuid[]`
  const like = `%${q.replace(/[%_\\]/g, (m) => `\\${m}`)}%`
  // For an AI client, pages hidden from AI (and their files) are left out.
  const visible = fromAiClient(req) ? sql`AND p.ai_visible` : sql``
  const visibleFile = fromAiClient(req)
    ? sql`AND (f.page_id IS NULL OR EXISTS (SELECT 1 FROM pages fp WHERE fp.id = f.page_id AND fp.ai_visible))`
    : sql``
  // Terms (headings) rank above whole pages, so a topic search lands on its section; theory pages
  // (topic hubs) rank above the lectures they summarise.
  const result = await db.execute<Record<string, unknown> & SearchHit & { rank: number }>(sql`
    (SELECT 'term' AS kind, t.page_id AS id, t.text AS title, p.course_id AS "courseId",
            p.title AS snippet,
            ts_rank(to_tsvector('simple', t.text), websearch_to_tsquery('simple', ${q}))
              + CASE WHEN t.text ILIKE ${like} THEN 2 ELSE 1 END
              + CASE WHEN p.type = 'theory' THEN 0.5 ELSE 0 END AS rank,
            t.node_id AS anchor
       FROM terms t JOIN pages p ON p.id = t.page_id
      WHERE p.course_id = ANY(${arr}) ${visible}
        AND (to_tsvector('simple', t.text) @@ websearch_to_tsquery('simple', ${q}) OR t.text ILIKE ${like})
      ORDER BY rank DESC LIMIT 15)
    UNION ALL
    (SELECT 'page', p.id, p.title, p.course_id,
            ts_headline('simple', p.content_text, websearch_to_tsquery('simple', ${q}),
                        'MaxWords=24, MinWords=8, StartSel=«, StopSel=»'),
            ts_rank(p.search_vector, websearch_to_tsquery('simple', ${q}))
              + CASE WHEN p.title ILIKE ${like} THEN 1 ELSE 0 END
              + CASE WHEN p.type = 'theory' THEN 0.5 ELSE 0 END,
            NULL
       FROM pages p
      WHERE p.course_id = ANY(${arr}) ${visible}
        AND (p.search_vector @@ websearch_to_tsquery('simple', ${q})
             OR p.title ILIKE ${like})
      ORDER BY 6 DESC LIMIT 20)
    UNION ALL
    (SELECT 'file', f.id, f.name, f.course_id, left(coalesce(f.text, ''), 160), 0.5, NULL
       FROM files f WHERE f.course_id = ANY(${arr}) ${visibleFile} AND f.name ILIKE ${like} LIMIT 10)
    UNION ALL
    (SELECT 'calculator', id, name, course_id, '', 0.5, NULL
       FROM calculators
      WHERE (course_id = ANY(${arr}) OR (course_id IS NULL AND owner_id = ${user.id})) AND name ILIKE ${like}
      LIMIT 10)`)
  res.json(result.rows.sort((a, b) => b.rank - a.rank).map(({ rank: _r, ...hit }) => hit))
})
