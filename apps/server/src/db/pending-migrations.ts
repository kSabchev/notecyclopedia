import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { pool } from './index'

/**
 * Migrations not yet applied to the database. The server does not apply them (`pnpm db:migrate` does), so after
 * pulling a branch with a new one its routes fail with server errors; the server names them at start instead.
 */

const here = path.dirname(fileURLToPath(import.meta.url))
const journalFile = path.resolve(here, '../../drizzle/meta/_journal.json')

interface JournalEntry {
  tag: string
  when: number
}

/** As drizzle's migrator decides: a migration is pending when it is newer than the last one applied. */
export function pendingOf(entries: JournalEntry[], lastApplied: number | null): string[] {
  return entries.filter((e) => lastApplied === null || e.when > lastApplied).map((e) => e.tag)
}

/** The tags of the migrations the database is missing (all of them on an empty database). */
export async function pendingMigrations(): Promise<string[]> {
  const journal = JSON.parse(await readFile(journalFile, 'utf8')) as { entries: JournalEntry[] }
  const { rows } = await pool.query<{ last: string | null }>(
    `SELECT CASE WHEN to_regclass('drizzle.__drizzle_migrations') IS NULL THEN NULL
       ELSE (SELECT max(created_at)::text FROM drizzle.__drizzle_migrations) END AS last`,
  )
  const last = rows[0]?.last
  return pendingOf(journal.entries, last ? Number(last) : null)
}

/** A warning naming the missing migrations, or null when the database is up to date. */
export function pendingWarning(tags: string[]): string | null {
  if (!tags.length) return null
  const list =
    tags.length > 5 ? `${tags.slice(0, 5).join(', ')} and ${tags.length - 5} more` : tags.join(', ')
  return `The database is missing ${tags.length} migration(s): ${list}. Run \`pnpm db:migrate\`, then restart.`
}
