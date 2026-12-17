import type { DocJSON } from '@nc/shared'
import { and, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../../db'

/**
 * How long revising a page takes, roughly: technical notes are read at about 100 words a minute, and each display
 * formula (or worked calculator) takes about two more to follow. Rounded to 5 minutes, from 5 to 120.
 */
const WORDS_A_MINUTE = 100
const MINUTES_A_FORMULA = 2

type Node = { type?: string; text?: string; content?: Node[] }

export function pageMinutes(content: DocJSON | null | undefined): number {
  let words = 0
  let formulas = 0
  const walk = (n: Node) => {
    if (n.type === 'text' && n.text) words += n.text.split(/\s+/).filter(Boolean).length
    else if (n.type === 'formula' || n.type === 'widget') formulas++
    for (const c of n.content ?? []) walk(c)
  }
  for (const n of (content?.content ?? []) as Node[]) walk(n)
  const minutes = words / WORDS_A_MINUTE + formulas * MINUTES_A_FORMULA
  return Math.min(120, Math.max(5, Math.round(minutes / 5) * 5))
}

/** The minutes of each page of a course (or of `pageIds` in it), by page id. */
export async function coursePageMinutes(
  courseId: string,
  pageIds?: string[],
): Promise<Record<string, number>> {
  if (pageIds && !pageIds.length) return {}
  const rows = await db
    .select({ id: schema.pages.id, content: schema.pages.content })
    .from(schema.pages)
    .where(and(eq(schema.pages.courseId, courseId), pageIds ? inArray(schema.pages.id, pageIds) : undefined))
  return Object.fromEntries(rows.map((r) => [r.id, pageMinutes(r.content as DocJSON)]))
}
