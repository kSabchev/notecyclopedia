import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { type Browser, type BrowserContext, type Page, test } from '@playwright/test'
import { textPdf } from './pdf'

/**
 * Phase 3.5 (docs/roadmap.md): what Home asks the server for, on a larger synthetic library. It records, rather than
 * asserts, the API requests, their bytes and the time until Home is usable (`data-ready`), five runs each:
 * - cold: a new tab opening Home;
 * - the full lists opened from Home: the calculator library, then (from Home again) Files;
 * - warm: back to Home from the library within the cache's 15 s;
 * - stale: back to Home from Files after the cache has gone stale;
 * - with history only, Home reloaded at 360 px on a slow phone network.
 * With empty reading history first, then with ten pages read. Results: test-results/audit/home-requests.
 */
const out = path.resolve(import.meta.dirname, '../../test-results/audit/home-requests')
mkdirSync(out, { recursive: true })

const RUNS = 5
const COURSES = 3
const PAGES_PER_COURSE = 60
const FILES = 60
const CALCULATORS = 30
const PINS = 6

const text = (t: string) => ({ type: 'text', text: t })
const p = (...content: unknown[]) => ({ type: 'paragraph', content })
const formula = (latex: string, label: string, description: string) => ({
  type: 'formula',
  attrs: { latex, label, description },
})

/**
 * `kb`: the response bodies as the app reads them. What was sent compressed is not measured: through the development
 * server's proxy the browser reports no sizes. `notModified`: answered 304.
 */
type Visit = {
  requests: number
  kb: number
  notModified: number
  ms: number
  endpoints: Record<string, string>
}

/** The API requests from now until `take()`, by endpoint (ids replaced by :id). */
function apiMeter(page: Page) {
  const endpoints: Record<string, string> = {}
  let bytes = 0
  let notModified = 0
  let count = 0
  const on = async (req: import('@playwright/test').Request) => {
    const url = new URL(req.url())
    if (!url.pathname.startsWith('/api/')) return
    count++
    const name = `${req.method()} ${url.pathname.replace(/[0-9a-f-]{36}/g, ':id')}${url.search}`
    try {
      const res = await req.response()
      const status = res?.status() ?? 0
      const size = status === 304 || !res ? 0 : (await res.body()).length
      if (status === 304) notModified++
      bytes += size
      endpoints[name] = `${status} ${Math.round(size / 102.4) / 10} kB`
    } catch {
      endpoints[name] = 'unread'
    }
  }
  page.on('requestfinished', on)
  return {
    async take(): Promise<Omit<Visit, 'ms'>> {
      // Requests finished but still being sized.
      await page.waitForTimeout(100)
      page.off('requestfinished', on)
      const kb = (n: number) => Math.round(n / 102.4) / 10
      return { requests: count, kb: kb(bytes), notModified, endpoints }
    },
  }
}

/** Runs `go` and times it until the screen at `route` is usable: its code loaded and its first requests answered. */
async function visit(page: Page, route: string, go: () => Promise<unknown>): Promise<Visit> {
  const meter = apiMeter(page)
  const start = Date.now()
  await go()
  await page.locator(`main[data-ready="${route}"]`).waitFor({ state: 'attached', timeout: 30_000 })
  const ms = Date.now() - start
  // Anything Home starts after it is usable (background refreshes) still counts as its work.
  await page.waitForLoadState('networkidle').catch(() => {})
  return { ...(await meter.take()), ms }
}

async function signUp(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Home audit')
  await page.getByLabel('Email').fill(`audit-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await page.waitForURL('/')
}

/** Three courses of 60 pages, 60 uploads, 30 calculators and six pinned formulas; nothing read yet. */
async function seed(page: Page) {
  const post = async <T>(url: string, data: unknown) => {
    const r = await page.request.post(url, { data })
    if (!r.ok()) throw new Error(`${url}: ${r.status()} ${await r.text()}`)
    const body = await r.text()
    return (body ? JSON.parse(body) : undefined) as T
  }
  const pageIds: string[] = []
  for (let c = 0; c < COURSES; c++) {
    const { id: courseId } = await post<{ id: string }>('/api/courses', { name: `Course ${c + 1}` })
    for (let i = 0; i < PAGES_PER_COURSE; i++) {
      const { id } = await post<{ id: string }>('/api/pages', {
        courseId,
        title: `Course ${c + 1}, note ${i + 1}`,
        type: i < 12 ? 'lecture' : 'note',
        ...(i < 12 ? { lectureNumber: i + 1 } : {}),
        content: {
          type: 'doc',
          content: [
            p(text(`Synthetic note ${i + 1}. `.repeat(20))),
            formula(`E_{${i + 1}} = \\frac{v^2}{2} - \\frac{\\mu}{r}`, `${i + 1}.1`, `Energy ${i + 1}`),
          ],
        },
      })
      pageIds.push(id)
    }
    if (c === 0) {
      for (let batch = 0; batch < FILES / 20; batch++) {
        const form = new FormData()
        for (let k = 0; k < 20; k++) {
          const n = batch * 20 + k + 1
          form.append(
            'files',
            new Blob([textPdf([`Upload ${n}`])], { type: 'application/pdf' }),
            `upload-${n}.pdf`,
          )
        }
        const r = await page.request.post('/api/files', { params: { courseId }, multipart: form })
        if (!r.ok()) throw new Error(`upload: ${r.status()} ${await r.text()}`)
      }
      for (let k = 0; k < CALCULATORS; k++)
        await post('/api/calculators', {
          courseId,
          spec: {
            version: 1,
            name: `Calculator ${k + 1}`,
            inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 42000 }],
            constants: { mu: 398600.4418 },
            outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
          },
        })
    }
  }
  const formulas = (await (await page.request.get('/api/formulas')).json()) as {
    pageId: string
    nodeId: string
  }[]
  for (const f of formulas.slice(0, PINS))
    await post('/api/formulas/pins', { pageId: f.pageId, nodeId: f.nodeId })
  return pageIds
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

function summarise(runs: Visit[]) {
  return {
    requests: median(runs.map((r) => r.requests)),
    kb: median(runs.map((r) => r.kb)),
    notModified: median(runs.map((r) => r.notModified)),
    ms: median(runs.map((r) => r.ms)),
    endpoints: runs[runs.length - 1].endpoints,
  }
}

async function homeLink(page: Page) {
  return page
    .getByRole('navigation')
    .getByRole('link', { name: /^Home$/ })
    .first()
}

/**
 * Home reloaded on the phone network of the performance setup (1.6 Mbit/s, 150 ms), after a first load has cached the
 * app's code: mostly the API's answers travel, so this is where their size shows.
 */
async function slowNetwork(browser: Browser) {
  const runs: Visit[] = []
  for (let run = 0; run < RUNS; run++) {
    const context = await browser.newContext({
      storageState: path.join(out, 'session.json'),
      viewport: { width: 360, height: 800 },
      timezoneId: 'Europe/Sofia',
    })
    const page = await context.newPage()
    await page.goto('/')
    await page.locator('main[data-ready="/"]').waitFor({ state: 'attached', timeout: 30_000 })
    await page.waitForLoadState('networkidle').catch(() => {})
    const cdp = await context.newCDPSession(page)
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 150,
      downloadThroughput: 200_000,
      uploadThroughput: 93_750,
    })
    runs.push(await visit(page, '/', () => page.reload()))
    if (!run) await page.screenshot({ path: path.join(out, 'history-phone.png'), fullPage: true })
    await context.close()
  }
  return { 'history phone reload': { ...summarise(runs), runs } }
}

async function measure(browser: Browser, state: string) {
  const results: Record<string, Visit[]> = { cold: [], warm: [], stale: [], files: [], calculators: [] }
  for (let run = 0; run < RUNS; run++) {
    const context: BrowserContext = await browser.newContext({
      storageState: path.join(out, 'session.json'),
      viewport: { width: 1440, height: 900 },
      timezoneId: 'Europe/Sofia',
    })
    const page = await context.newPage()
    // Every move after the first load is inside the app, by its links, as a student would move.
    const home = async () => (await homeLink(page)).click()
    results.cold.push(await visit(page, '/', () => page.goto('/')))
    if (!run)
      await page.screenshot({
        path: path.join(out, `${state.replace(' ', '-')}-desktop.png`),
        fullPage: true,
      })
    results.calculators.push(
      await visit(page, '/calculators', () =>
        page.getByRole('complementary').getByRole('link', { name: 'Library' }).click(),
      ),
    )
    results.warm.push(await visit(page, '/', home))
    results.files.push(
      await visit(page, '/files', () => page.getByRole('link', { name: 'Manage files' }).click()),
    )
    await page.waitForTimeout(16_000)
    results.stale.push(await visit(page, '/', home))
    await context.close()
  }
  return Object.fromEntries(
    Object.entries(results).map(([k, v]) => [`${state} ${k}`, { ...summarise(v), runs: v }]),
  )
}

test('Home requests on a larger library', async ({ browser }) => {
  test.setTimeout(900_000)
  const context = await browser.newContext({ timezoneId: 'Europe/Sofia' })
  const page = await context.newPage()
  await signUp(page)
  const pageIds = await seed(page)
  await context.storageState({ path: path.join(out, 'session.json') })
  await context.close()

  const empty = await measure(browser, 'empty history')

  const reader = await browser.newContext({ storageState: path.join(out, 'session.json') })
  for (const id of pageIds.slice(0, 10)) await reader.request.post(`/api/pages/${id}/visit`)
  await reader.close()
  const read = await measure(browser, 'history')
  const phone = await slowNetwork(browser)

  const all = { ...empty, ...read, ...phone }
  writeFileSync(path.join(out, 'metrics.json'), JSON.stringify(all, null, 2))
  // The Home screen's own queries, as the app counts them, are in the endpoints of the last run.
  const table = Object.entries(all).map(
    ([k, v]) =>
      `${k.padEnd(26)} ${String(v.requests).padStart(3)} req (${v.notModified} not modified) ${String(v.kb).padStart(7)} kB ${String(v.ms).padStart(6)} ms`,
  )
  writeFileSync(path.join(out, 'summary.txt'), `${table.join('\n')}\n`)
  console.log(table.join('\n'))
  console.log(
    JSON.stringify(Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.endpoints])), null, 1),
  )
})
