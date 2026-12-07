import { createHash } from 'node:crypto'

/**
 * AI results kept for a while, so leaving a screen and asking again shows the same result instead of losing it or
 * paying for it twice. Kept in memory, per user and per exact request (including what the result depends on, such
 * as a page's revision or a calculator's definition); a restart forgets them. A request still being answered is
 * shared too, so asking again meanwhile waits for the same answer.
 */

/** How long a result is kept. */
export const AI_RESULT_TTL_MS = 15 * 60_000
/** At most this many results are kept; the oldest go first. */
const MAX_RESULTS = 500

type Entry = { value: Promise<unknown>; createdAt: number }
const results = new Map<string, Entry>()

/** When a result was made, if it was kept from an earlier identical request (null when made just now). */
export type Remembered<T> = T & { rememberedAt: string | null }

/**
 * The result of `make` for this user and request, made now or kept from an identical request in the last
 * {@link AI_RESULT_TTL_MS}. With `fresh`, a new one is always made (and kept in place of the old one).
 */
export async function remembered<T extends object>(
  userId: string,
  operation: string,
  request: unknown,
  fresh: boolean,
  make: () => Promise<T>,
  now = Date.now(),
): Promise<Remembered<T>> {
  const key = `${userId}:${operation}:${createHash('sha256').update(JSON.stringify(request)).digest('hex')}`
  for (const [k, entry] of results) if (now - entry.createdAt > AI_RESULT_TTL_MS) results.delete(k)
  const kept = fresh ? undefined : results.get(key)
  if (kept) {
    const value = (await kept.value) as T
    return { ...value, rememberedAt: new Date(kept.createdAt).toISOString() }
  }
  const entry: Entry = { value: make(), createdAt: now }
  // Deleted first, so a renewed result moves to the end and the oldest are dropped first.
  results.delete(key)
  results.set(key, entry)
  while (results.size > MAX_RESULTS) results.delete(results.keys().next().value as string)
  try {
    return { ...((await entry.value) as T), rememberedAt: null }
  } catch (error) {
    // A failure is not kept: asking again tries again.
    if (results.get(key) === entry) results.delete(key)
    throw error
  }
}

/** Forget every kept result (tests). */
export function forgetAiResults() {
  results.clear()
}
