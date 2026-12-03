import { createHash, randomBytes } from 'node:crypto'
import type { TokenScope } from '@nc/shared'
import { eq } from 'drizzle-orm'
import type { SessionUser } from '../auth'
import { db, schema } from '../db'

/** Personal access tokens: `nc_` and 43 random characters. Only their SHA-256 is stored. */

export const TOKEN_PREFIX = 'nc_'

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export const newToken = () => `${TOKEN_PREFIX}${randomBytes(32).toString('base64url')}`

/** How often a token's "last used" time is updated, at most. */
const LAST_USED_EVERY_MS = 60_000

/** The user a token belongs to, or null for an unknown (or revoked) one. Notes when it was last used. */
export async function tokenUser(
  token: string,
): Promise<{ user: SessionUser; tokenId: string; tokenName: string; scope: TokenScope } | null> {
  if (!token.startsWith(TOKEN_PREFIX)) return null
  const [row] = await db
    .select({ token: schema.apiTokens, user: schema.user })
    .from(schema.apiTokens)
    .innerJoin(schema.user, eq(schema.user.id, schema.apiTokens.userId))
    .where(eq(schema.apiTokens.tokenHash, hashToken(token)))
  if (!row) return null
  const used = row.token.lastUsedAt?.getTime() ?? 0
  if (Date.now() - used > LAST_USED_EVERY_MS)
    await db
      .update(schema.apiTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(schema.apiTokens.id, row.token.id))
  return {
    user: row.user as SessionUser,
    tokenId: row.token.id,
    tokenName: row.token.name,
    scope: row.token.scope,
  }
}
