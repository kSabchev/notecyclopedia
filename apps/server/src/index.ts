import { createApp } from './app'
import { pendingMigrations, pendingWarning } from './db/pending-migrations'
import { env } from './env'
import { log } from './log'
import { startJobs, stopJobs } from './services/jobs'

// Missing migrations make some routes fail; say which before the first request does.
const missing = pendingWarning(await pendingMigrations().catch(() => []))
if (missing) log.warn('migrations pending', { message: missing })

const app = createApp()
await startJobs()
const server = app.listen(env.port, () => log.info('listening', { url: `http://localhost:${env.port}` }))

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, async () => {
    server.close()
    await stopJobs()
    process.exit(0)
  })
