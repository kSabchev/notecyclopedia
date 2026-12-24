import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { toNodeHandler } from 'better-auth/node'
import express from 'express'
import { auth } from './auth'
import { errorHandler, requireUser } from './http'
import { logRequests } from './log'
import { ai } from './routes/ai'
import { backup } from './routes/backup'
import { calculators } from './routes/calculators'
import { courses } from './routes/courses'
import { daily } from './routes/daily'
import { files } from './routes/files'
import { formulas } from './routes/formulas'
import { lectures } from './routes/lectures'
import { links } from './routes/links'
import { mockExams } from './routes/mock-exams'
import { overview } from './routes/overview'
import { pageRevisions } from './routes/page-revisions'
import { pages } from './routes/pages'
import { pastExams } from './routes/past-exams'
import { reports } from './routes/reports'
import { search } from './routes/search'
import { study } from './routes/study'
import { tokens } from './routes/tokens'
import { admin } from './services/claude-usage'
import { countActions } from './services/feature-usage'
import { webFiles } from './web-files'

export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(logRequests)

  app.all('/api/auth/*splat', toNodeHandler(auth))
  app.use(express.json({ limit: '5mb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true })
  })

  const api = express.Router()
  api.use(requireUser)
  api.use(countActions)
  api.use('/courses', courses)
  api.use('/pages', pages)
  api.use('/pages', pageRevisions)
  api.use('/formulas', formulas)
  api.use('/files', files)
  api.use('/calculators', calculators)
  api.use('/backup', backup)
  api.use('/search', search)
  api.use('/ai', ai)
  api.use('/daily', daily)
  api.use('/study', study)
  api.use('/past-exams', pastExams)
  api.use('/mock-exams', mockExams)
  api.use('/lectures', lectures)
  api.use('/links', links)
  api.use('/overview', overview)
  api.use('/tokens', tokens)
  api.use('/reports', reports)
  api.use('/admin', admin)
  app.use('/api', api)

  const webDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/dist')
  if (existsSync(webDist)) app.use(webFiles(webDist))

  app.use(errorHandler)
  return app
}
