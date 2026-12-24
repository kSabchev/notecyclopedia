// First: the rest opens the database this names.
import './use-test-database'

import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Anthropic from '@anthropic-ai/sdk'
import { env } from '../src/env'
import type { createMessage, streamText } from '../src/services/claude-client'
import { estimateCost } from '../src/services/claude-usage'
import { CASES, type EvalCase } from './cases'
import type { CheckResult } from './checks'
import { closeDatabase } from './course'
import { DATABASE_CASES } from './database-cases'
import { hasTestDatabase } from './use-test-database'

/**
 * Prompt evals: each case sends a fixed input through the app's real prompt and parsing code to the real API, then
 * checks the answer. Tests stub Claude, so only this notices a prompt change that makes answers worse, or a request
 * the API now rejects.
 *
 *   pnpm evals                       list the cases and what a run would cost (no API calls)
 *   pnpm evals --run                 run them all
 *   pnpm evals --run article quiz    run the cases whose id contains one of these words
 *
 * Calls go straight to the API: not to the usage log or a user's daily budget. Results are compared with the last
 * run (kept in evals/.last-run.json, not committed).
 */

const here = path.dirname(fileURLToPath(import.meta.url))
const lastRunFile = path.join(here, '.last-run.json')

interface CaseResult {
  id: string
  ok: boolean
  checks: CheckResult[]
  error?: string
  costUsd: number
  outputTokens: number
  seconds: number
}

const args = process.argv.slice(2)
const run = args.includes('--run')
const words = args.filter((a) => !a.startsWith('--'))
const ALL = [...CASES, ...DATABASE_CASES]
const wanted = ALL.filter((c) => !words.length || words.some((w) => c.id.includes(w)))
const chosen = wanted.filter((c) => hasTestDatabase || !c.needsDatabase)
const skipped = wanted.filter((c) => !chosen.includes(c))
const dollars = (n: number) => `$${n > 0 && n < 0.01 ? n.toFixed(4) : n.toFixed(3)}`

if (!wanted.length) {
  console.log(`No case matches ${words.join(', ')}. Cases: ${ALL.map((c) => c.id).join(', ')}`)
  process.exit(1)
}

if (skipped.length)
  console.log(
    `Skipped, as NC_TEST_DATABASE_URL is not set: ${skipped.map((c) => c.id).join(', ')}. They read a course seeded there.\n`,
  )

if (!run) {
  for (const c of chosen) console.log(`${c.id.padEnd(24)} ${dollars(c.estimateUsd).padStart(7)}  ${c.about}`)
  const total = chosen.reduce((n, c) => n + c.estimateUsd, 0)
  console.log(`\n${chosen.length} case(s), about ${dollars(total)} a run. Add --run to call the API.`)
  process.exit(0)
}

if (!env.anthropicKey) {
  console.error('ANTHROPIC_API_KEY is not set (in .env): the evals call the real API.')
  process.exit(1)
}
const client = new Anthropic({ apiKey: env.anthropicKey })

/** The app's Claude call without the usage log and budget: the same request, sent as the app sends it. */
function evalCreate(spent: { costUsd: number; outputTokens: number }): typeof createMessage {
  return async (request, opts) => {
    const response = opts.stream
      ? await client.messages.stream(request).finalMessage()
      : await client.messages.create(request)
    spent.costUsd += Number(estimateCost(response.model, response.usage) ?? 0)
    spent.outputTokens += response.usage.output_tokens
    opts.meter?.add(response.model, response.usage)
    return response
  }
}

/** The same for a chat answer, which streams. */
function evalStream(spent: { costUsd: number; outputTokens: number }): typeof streamText {
  return async function* (request, opts) {
    const stream = client.messages.stream(request)
    for await (const event of stream)
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') yield event.delta.text
    const response = await stream.finalMessage()
    spent.costUsd += Number(estimateCost(response.model, response.usage) ?? 0)
    spent.outputTokens += response.usage.output_tokens
    opts.meter?.add(response.model, response.usage)
    return response
  }
}

async function runCase(c: EvalCase): Promise<CaseResult> {
  const spent = { costUsd: 0, outputTokens: 0 }
  const started = Date.now()
  try {
    const checks = await c.run(evalCreate(spent), 'evals', evalStream(spent))
    return {
      id: c.id,
      ok: checks.every((x) => x.ok),
      checks,
      ...spent,
      seconds: (Date.now() - started) / 1000,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return {
      id: c.id,
      ok: false,
      checks: [],
      error: message,
      ...spent,
      seconds: (Date.now() - started) / 1000,
    }
  }
}

const previous: CaseResult[] = existsSync(lastRunFile) ? JSON.parse(await readFile(lastRunFile, 'utf8')) : []
const results: CaseResult[] = []
// One at a time: easier to read, and well within rate limits.
for (const c of chosen) {
  const r = await runCase(c)
  results.push(r)
  const before = previous.find((p) => p.id === c.id)
  const change =
    before && before.ok !== r.ok ? (r.ok ? '  (fixed since last run)' : '  (worse than last run)') : ''
  console.log(
    `${r.ok ? 'PASS' : 'FAIL'} ${c.id}  ${dollars(r.costUsd)}, ${r.outputTokens} output tokens, ${r.seconds.toFixed(0)} s${change}`,
  )
  if (r.error) console.log(`     error: ${r.error}`)
  for (const x of r.checks)
    if (!x.ok || words.length)
      console.log(`     ${x.ok ? 'ok  ' : 'FAIL'} ${x.name}${x.detail ? `: ${x.detail}` : ''}`)
}

await closeDatabase()
const passed = results.filter((r) => r.ok).length
const cost = results.reduce((n, r) => n + r.costUsd, 0)
console.log(`\n${passed} of ${results.length} passed, ${dollars(cost)} in all.`)
// Keep earlier results of cases not run this time, so a partial run still compares the rest next time.
const kept = previous.filter((p) => !results.some((r) => r.id === p.id))
await writeFile(lastRunFile, JSON.stringify([...kept, ...results], null, 2))
// Not process.exit(): on Windows it can abort Node while the API's keep-alive sockets are still closing.
process.exitCode = passed === results.length ? 0 : 1
