import { Router } from 'express'
import { z } from 'zod'
import { HttpError, me } from '../http'
import { log, withoutQuotes } from '../log'
import { countUsage } from '../services/feature-usage'

/** What the web app reports about itself: errors it ran into, and which screens were opened. */
export const reports = Router()

/** A screen as its route pattern (`/pages/$pageId`), never an address with an id in it. */
const screen = z.string().regex(/^\/[a-z$/-]{0,60}$/i)
/** Errors come in bursts; a few say enough. Per user and minute, in memory. */
const PER_MINUTE = 10
const recent = new Map<string, { minute: number; count: number }>()

reports.post('/errors', (req, res) => {
  const minute = Math.floor(Date.now() / 60_000)
  const own = recent.get(me(req).id)
  const count = own?.minute === minute ? own.count + 1 : 1
  if (recent.size > 1000) recent.clear()
  recent.set(me(req).id, { minute, count })
  if (count > PER_MINUTE) throw new HttpError(429, 'Too many error reports')
  const report = z
    .object({
      name: z.string().max(80),
      message: z.string().max(2000),
      stack: z.string().max(8000).optional(),
      screen: screen.optional(),
    })
    .parse(req.body)
  log.error('web app error', {
    error: report.name,
    // The web app already leaves quoted text out; do it here too, as it must never be in the log.
    message: withoutQuotes(report.message),
    screen: report.screen,
    stack: report.stack
      ?.split('\n')
      .filter((line) => /(^\s+at |@).*:\d+:\d+/.test(line))
      .map((line) => line.replace(/\?[^\s):]*/g, ''))
      .slice(0, 12)
      .join('\n'),
  })
  res.status(204).end()
})

reports.post('/screens', async (req, res) => {
  const { screens } = z
    .object({ screens: z.record(screen, z.number().int().min(1).max(500)) })
    .refine((b) => Object.keys(b.screens).length <= 60, 'Too many screens')
    .parse(req.body)
  await countUsage(screens)
  res.status(204).end()
})
