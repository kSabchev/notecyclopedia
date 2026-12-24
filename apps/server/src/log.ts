import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'
import type { NextFunction, Request, Response } from 'express'

/**
 * The server's log: one JSON object per line in production (for a log viewer or `jq`), a readable line otherwise.
 * Every line written while a request is handled carries its id, which the answer also carries (`x-request-id`), so a
 * reported failure can be found.
 *
 * Never logged: notes, answers, prompts, file names, email addresses, credentials, or the values in an address or a
 * query. `errorFields` keeps to that for errors, whose messages can quote any of these.
 */

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40, silent: 100 } as const
type Level = Exclude<keyof typeof LEVELS, 'silent'>
export type LogFields = Record<string, unknown>

const requests = new AsyncLocalStorage<{ requestId: string }>()
export const requestId = () => requests.getStore()?.requestId

const threshold = () => {
  const wanted = process.env.LOG_LEVEL as keyof typeof LEVELS | undefined
  return LEVELS[wanted && wanted in LEVELS ? wanted : 'info']
}

const readable = (value: unknown) => (typeof value === 'string' ? value : JSON.stringify(value))

/** One log line; exported for tests. */
export function logLine(
  level: Level,
  event: string,
  fields: LogFields,
  json: boolean,
  now = new Date(),
): string {
  const entry = { time: now.toISOString(), level, event, requestId: requestId(), ...fields }
  if (json) return JSON.stringify(entry)
  const { stack, ...rest } = fields
  const details = Object.entries({ requestId: requestId(), ...rest })
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${readable(value)}`)
  return [`${level.toUpperCase()} ${event}`, ...details].join(' ') + (stack ? `\n${stack}` : '')
}

function write(level: Level, event: string, fields: LogFields = {}) {
  if (LEVELS[level] < threshold()) return
  const line = logLine(level, event, fields, process.env.NODE_ENV === 'production')
  ;(LEVELS[level] >= LEVELS.warn ? process.stderr : process.stdout).write(`${line}\n`)
}

export const log = {
  /** Every request, for looking into a problem (`LOG_LEVEL=debug`). */
  debug: (event: string, fields?: LogFields) => write('debug', event, fields),
  info: (event: string, fields?: LogFields) => write('info', event, fields),
  /** Something failed and the app went on without it. */
  warn: (event: string, fields?: LogFields) => write('warn', event, fields),
  /** Something a user asked for failed. */
  error: (event: string, fields?: LogFields) => write('error', event, fields),
}

/** Quoted text in an error message can be anyone's notes: `Unexpected token in "Kepler…"`. */
export const withoutQuotes = (message: string) =>
  message.replace(/"[^"]*"|'[^']*'|`[^`]*`|“[^”]*”/g, '"…"').slice(0, 300)

const frames = (stack: string | undefined) =>
  stack
    ?.split('\n')
    .filter((line) => /^\s+at /.test(line))
    .slice(0, 12)
    .join('\n')

/**
 * An error for the log: its kind, where it happened, and a message without quoted text. A database error's message
 * holds the whole query with its values (a page's text, an answer), so only its code and the table are kept.
 */
export function errorFields(error: unknown): LogFields {
  if (!(error instanceof Error)) return { error: typeof error }
  const cause = error.cause as Record<string, unknown> | undefined
  const database = [error as unknown as Record<string, unknown>, cause].find(
    (e) => e && typeof e.code === 'string' && ('severity' in e || 'routine' in e),
  )
  if (database || 'query' in error)
    return {
      error: 'DatabaseError',
      code: database?.code,
      table: database?.table,
      constraint: database?.constraint,
      stack: frames(error.stack),
    }
  const { code, status } = error as { code?: unknown; status?: unknown }
  return {
    error: error.name,
    ...(code !== undefined && { code }),
    ...(status !== undefined && { status }),
    message: withoutQuotes(error.message),
    stack: frames(error.stack),
  }
}

/** The route that handled a request, e.g. `/api/pages/:id`: its pattern, so no ids or search text are logged. */
export function routeOf(req: Request): string {
  const pattern = (req.route as { path?: unknown } | undefined)?.path
  if (typeof pattern !== 'string') return '(no route)'
  if (pattern.startsWith('/api')) return pattern
  // Once a handler has failed, Express has forgotten the router it was in: every router is at `/api/<name>`.
  const mounted = req.baseUrl || req.originalUrl.split('?')[0]?.split('/').slice(0, 3).join('/')
  return `${mounted}${pattern === '/' ? '' : pattern}`
}

/** Gives the request an id, and logs it when it fails on the server (always) or finishes (`LOG_LEVEL=debug`). */
export function logRequests(req: Request, res: Response, next: NextFunction) {
  // Short enough to read out; unique enough to find in a log.
  const id = randomUUID().slice(0, 8)
  const started = performance.now()
  res.setHeader('x-request-id', id)
  requests.run({ requestId: id }, () => {
    res.on('finish', () => {
      const fields = {
        method: req.method,
        route: routeOf(req),
        status: res.statusCode,
        ms: Math.round(performance.now() - started),
      }
      if (res.statusCode >= 500) log.error('request failed', fields)
      else log.debug('request', fields)
    })
    next()
  })
}
