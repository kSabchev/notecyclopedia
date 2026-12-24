import { existsSync } from 'node:fs'
import path from 'node:path'
import express, { type NextFunction, type Request, type Response, Router } from 'express'

/** Copies made by the web build (`compressed` in apps/web/vite.config.ts), best first. */
const ENCODINGS = [
  ['br', '.br'],
  ['gzip', '.gz'],
] as const

/** Points a request for a built file at its compressed copy, when there is one the browser accepts. */
function preferCompressed(assets: string) {
  const has = new Map<string, boolean>()
  return (req: Request, res: Response, next: NextFunction) => {
    // Built names are flat and have no odd characters; anything else is left to express.static.
    const name = /^\/([\w.-]+)$/.exec(req.path)?.[1]
    if (!name || (req.method !== 'GET' && req.method !== 'HEAD')) return next()
    for (const [encoding, suffix] of ENCODINGS) {
      const copy = `${name}${suffix}`
      if (!has.has(copy)) has.set(copy, existsSync(path.join(assets, copy)))
      if (!has.get(copy)) continue
      res.vary('Accept-Encoding')
      if (!req.acceptsEncodings(encoding)) continue
      res.type(path.extname(name))
      res.setHeader('content-encoding', encoding)
      req.url = `/${copy}`
      break
    }
    next()
  }
}

/** The built web app. */
export function webFiles(webDist: string) {
  const router = Router()
  const assets = path.join(webDist, 'assets')
  // Built files have a content hash in their name, so they never change and can be cached for good.
  // index.html is checked on every visit: an old copy would point to files a newer build has removed.
  router.use(
    '/assets',
    preferCompressed(assets),
    express.static(assets, { index: false, immutable: true, maxAge: '1y', fallthrough: false }),
  )
  router.use(express.static(webDist, { index: false, maxAge: '1h' }))
  router.get(/^(?!\/api\/).*/, (_req, res) => {
    res.setHeader('cache-control', 'no-cache')
    res.sendFile(path.join(webDist, 'index.html'))
  })
  return router
}
