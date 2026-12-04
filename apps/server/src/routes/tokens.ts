import { type ApiToken, TOKEN_SCOPES, type TokenScope } from '@nc/shared'
import { and, count, desc, eq } from 'drizzle-orm'
import { Router } from 'express'
import { z } from 'zod'
import { db, schema } from '../db'
import { HttpError, me, notFound, param } from '../http'
import { hashToken, newToken } from '../services/api-tokens'

/**
 * Your personal access tokens, for the MCP server and other programs that read your notes as you. Only reachable
 * when signed in (a token cannot make or see tokens; see `requireUser`).
 */
export const tokens = Router()

const MAX_TOKENS = 20

const listed = {
  id: schema.apiTokens.id,
  name: schema.apiTokens.name,
  start: schema.apiTokens.start,
  scope: schema.apiTokens.scope,
  createdAt: schema.apiTokens.createdAt,
  lastUsedAt: schema.apiTokens.lastUsedAt,
}

const toApiToken = (row: {
  id: string
  name: string
  start: string
  scope: TokenScope
  createdAt: Date
  lastUsedAt: Date | null
}): ApiToken => ({
  ...row,
  createdAt: row.createdAt.toISOString(),
  lastUsedAt: row.lastUsedAt?.toISOString() ?? null,
})

tokens.get('/', async (req, res) => {
  const rows = await db
    .select(listed)
    .from(schema.apiTokens)
    .where(eq(schema.apiTokens.userId, me(req).id))
    .orderBy(desc(schema.apiTokens.createdAt))
  res.json(rows.map(toApiToken))
})

/** Make a token, read-only unless asked otherwise. The response is the only time the token itself is shown. */
tokens.post('/', async (req, res) => {
  const { name, scope } = z
    .object({ name: z.string().trim().min(1).max(60), scope: z.enum(TOKEN_SCOPES).default('read') })
    .parse(req.body)
  const user = me(req)
  const [made] = await db
    .select({ n: count() })
    .from(schema.apiTokens)
    .where(eq(schema.apiTokens.userId, user.id))
  if ((made?.n ?? 0) >= MAX_TOKENS)
    throw new HttpError(400, `You have ${MAX_TOKENS} tokens already. Revoke one you no longer use.`)
  const token = newToken()
  const [row] = await db
    .insert(schema.apiTokens)
    .values({ userId: user.id, name, scope, tokenHash: hashToken(token), start: token.slice(0, 7) })
    .returning(listed)
  if (!row) throw new Error('The token was not saved')
  res.status(201).json({ ...toApiToken(row), token })
})

tokens.delete('/:id', async (req, res) => {
  const id = z.string().uuid().parse(param(req, 'id'))
  const removed = await db
    .delete(schema.apiTokens)
    .where(and(eq(schema.apiTokens.id, id), eq(schema.apiTokens.userId, me(req).id)))
    .returning({ id: schema.apiTokens.id })
  if (!removed.length) throw notFound('Token not found')
  res.status(204).end()
})
