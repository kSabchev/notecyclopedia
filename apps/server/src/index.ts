import { createApp } from './app'
import { pendingMigrations, pendingWarning } from './db/pending-migrations'
import { env } from './env'
import { startJobs, stopJobs } from './services/jobs'

// Missing migrations make some routes fail; say which before the first request does.
const missing = pendingWarning(await pendingMigrations().catch(() => []))
if (missing) console.warn(`\n⚠ ${missing}\n`)

const app = createApp()
await startJobs()
const server = app.listen(env.port, () => console.log(`Notecyclopedia API on http://localhost:${env.port}`))

for (const sig of ['SIGINT', 'SIGTERM'] as const)
  process.on(sig, async () => {
    server.close()
    await stopJobs()
    process.exit(0)
  })
