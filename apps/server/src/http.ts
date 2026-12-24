import { LOCALES, type TokenScope } from '@nc/shared'
import { fromNodeHeaders } from 'better-auth/node'
import type { NextFunction, Request, Response } from 'express'
import { ZodError, z } from 'zod'
import { type SessionUser, auth } from './auth'
import { errorFields, log, requestId, routeOf } from './log'
import { tokenUser } from './services/api-tokens'

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const notFound = (what = 'Not found') => new HttpError(404, what)
export const forbidden = () => new HttpError(403, 'You do not have access to this')

declare global {
  namespace Express {
    interface Request {
      user?: SessionUser
      /** Set when the request was signed in with a personal access token rather than a session. */
      tokenId?: string
      tokenScope?: TokenScope
      /** The token's name, e.g. "Claude Desktop", for the page history of what it changed. */
      tokenName?: string
    }
  }
}

/**
 * What a token may read: the notes, formulas, calculators, overview and plans. Not tokens themselves, the backup, files,
 * AI chats or the admin pages.
 */
const TOKEN_ROUTES = /^\/(courses|pages|formulas|search|calculators|overview|study)(\/|$)/

/**
 * The only changes a `write` token may make, all of them easy to see and undo: add a section to a page (a new revision),
 * create a page, save a calculator, and tick off (or untick) a plan task. Nothing is deleted, moved or shared.
 */
const TOKEN_WRITES: [method: string, path: RegExp][] = [
  ['POST', /^\/pages\/?$/],
  ['POST', /^\/pages\/[^/]+\/append\/?$/],
  ['POST', /^\/calculators\/?$/],
  // Change or archive a calculator; deleting one needs you signed in.
  ['PUT', /^\/calculators\/[^/]+\/?$/],
  ['PATCH', /^\/calculators\/[^/]+\/archive\/?$/],
  ['PATCH', /^\/study\/plans\/[^/]+\/items\/[^/]+\/?$/],
]

/**
 * The request comes from a program signed in with a token, such as the MCP server, which hands what it reads to an AI:
 * pages hidden from AI (`aiVisible` off) are left out for it.
 */
export const fromAiClient = (req: Request) => req.tokenId !== undefined

/**
 * Signs the request in: with a personal access token (`Authorization: Bearer nc_…`), which can read and, if it may
 * write, make the changes in `TOKEN_WRITES`; or with the session cookie.
 */
export async function requireUser(req: Request, _res: Response, next: NextFunction) {
  try {
    const bearer = /^Bearer\s+(\S+)$/i.exec(req.headers.authorization ?? '')?.[1]
    if (bearer) {
      const found = await tokenUser(bearer)
      if (!found) return next(new HttpError(401, 'Invalid or revoked token'))
      if (!TOKEN_ROUTES.test(req.path))
        return next(new HttpError(403, 'Sign in to use this; a token cannot.'))
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        if (found.scope !== 'write')
          return next(
            new HttpError(
              403,
              'This token can only read. To let Claude save, make a token that may write under Profile → Access tokens.',
            ),
          )
        if (!TOKEN_WRITES.some(([method, path]) => method === req.method && path.test(req.path)))
          return next(new HttpError(403, 'Sign in to do this; a token cannot.'))
      }
      req.user = found.user
      req.tokenId = found.tokenId
      req.tokenScope = found.scope
      req.tokenName = found.tokenName
      return next()
    }
    const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) })
    if (!s) return next(new HttpError(401, 'Sign in required'))
    req.user = s.user
    next()
  } catch (e) {
    next(e)
  }
}

/** The signed-in user; only valid after requireUser. */
export const me = (req: Request): SessionUser => {
  if (!req.user) throw new HttpError(401, 'Sign in required')
  return req.user
}

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message })
  if (err instanceof ZodError) return res.status(400).json({ error: 'Invalid input', issues: err.issues })
  // Errors from Express itself carry a status: malformed JSON (400), a body over the limit (413), a missing
  // built file (404). They are the client's, not a server failure.
  const status = (err as { status?: unknown } | null)?.status
  if (typeof status === 'number' && status >= 400 && status < 500) {
    const message = status === 404 ? 'Not found' : status === 413 ? 'Request too large' : 'Invalid request'
    return res.status(status).json({ error: message })
  }
  log.error('unexpected error', { method: req.method, route: routeOf(req), ...errorFields(err) })
  const reference = requestId()
  res.status(500).json({ error: `Something went wrong${reference ? ` (reference ${reference})` : ''}` })
}

/** Express route params are typed loosely in v5; this reads one as a string. */
export const param = (req: Request, name: string): string => {
  const v = req.params[name]
  if (typeof v !== 'string') throw new HttpError(400, `Missing ${name}`)
  return v
}

/** The reader's interface language: the fallback for AI text when the notes are too short to tell their language. */
export const localeInput = z.enum(LOCALES).optional()

/**
 * Sends the response as a file named `name`: downloaded, or shown in the browser with `inline`. The header carries an
 * ASCII name for old browsers and the full name for the rest (RFC 6266).
 */
export function sendAs(res: Response, name: string, opts: { type?: string; inline?: boolean } = {}) {
  if (opts.type) res.setHeader('content-type', opts.type)
  const ascii = name.replace(/[^\x20-\x7e]|["\\]/g, '_')
  res.setHeader(
    'content-disposition',
    `${opts.inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`,
  )
}
