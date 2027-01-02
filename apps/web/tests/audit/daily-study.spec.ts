import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { type Browser, type Locator, type Page, test } from '@playwright/test'
import { appToday } from '../e2e/today'
import { imageOnlyPdf, textPdf } from './pdf'

/**
 * Phase 3.1 baseline (docs/roadmap.md): one study session walked at desktop and 360 px with synthetic data and no AI.
 * It records, rather than asserts, what a student has to do: actions, scrolling, requests and waits at each step,
 * and what was lost on the way. Results: test-results/audit/daily-study (metrics.json and screenshots).
 * Run it again after the Phase 3 changes and compare.
 */
const out = path.resolve(import.meta.dirname, '../../test-results/audit/daily-study')
mkdirSync(out, { recursive: true })

const viewports = {
  desktop: { width: 1440, height: 900 },
  phone: { width: 360, height: 800 },
} as const
type ViewportName = keyof typeof viewports

type Step = {
  viewport: ViewportName | 'n/a'
  journey: string
  step: string
  actions: number
  /** Viewport heights scrolled to reach the target (0 when it was on screen). */
  screensScrolled: number
  apiRequests: number
  apiKB: number
  ms: number
  notes: string[]
}
const steps: Step[] = []
const findings: Record<string, unknown> = {}

const text = (t: string) => ({ type: 'text', text: t })
const math = (latex: string) => ({ type: 'mathInline', attrs: { latex } })
const p = (...content: unknown[]) => ({ type: 'paragraph', content })
const h2 = (t: string) => ({ type: 'heading', attrs: { level: 2 }, content: [text(t)] })
const formula = (latex: string, label: string, description: string) => ({
  type: 'formula',
  attrs: { latex, label, description },
})

const SECTIONS = [
  'Equations of motion',
  'Reduced mass',
  'Angular momentum',
  'Kepler’s second law',
  'The orbit equation',
  'Conic sections',
  'Eccentricity vector',
  'Periapsis and apoapsis',
  'Specific energy',
  'Vis-viva',
  'Circular orbits',
  'Escape speed',
  'Orbital period',
  'Mean anomaly',
  'Kepler’s equation',
  'Summary',
]
/** The passage the student finds hard and comes back to. */
const PASSAGE = '9. Specific energy'

function longLecture() {
  const content: unknown[] = []
  SECTIONS.forEach((title, i) => {
    content.push(h2(`${i + 1}. ${title}`))
    for (let k = 0; k < 3; k++)
      content.push(
        p(
          text(
            `Paragraph ${k + 1} of ${title.toLowerCase()}. Two point masses attract each other along the line between them; `,
          ),
          math('\\mu = G(m_1 + m_2)'),
          text(
            ' collects the masses into one gravitational parameter, so the relative motion obeys a single equation whose solutions are conic sections. The constants of that motion are what an exam asks you to use.',
          ),
        ),
      )
    content.push(formula(`\\varepsilon_{${i + 1}} = \\frac{v^2}{2} - \\frac{\\mu}{r}`, `1.${i + 1}`, title))
    if (i === 9)
      content.push(
        formula(
          'v^2 = \\mu \\left( \\frac{2}{r} - \\frac{1}{a} \\right) \\quad\\Longleftrightarrow\\quad \\varepsilon = -\\frac{\\mu}{2a} = \\frac{v_p^2}{2} - \\frac{\\mu}{r_p} = \\frac{v_a^2}{2} - \\frac{\\mu}{r_a} = \\frac{v_\\infty^2}{2}\\Big|_{e=1}',
          '1.wide',
          'Vis-viva and energy in one line (a wide equation)',
        ),
      )
  })
  return { type: 'doc', content }
}

/** Counts API requests and bytes from now until `take()`. */
function apiMeter(page: Page) {
  let count = 0
  let bytes = 0
  const on = async (req: import('@playwright/test').Request) => {
    if (!new URL(req.url()).pathname.startsWith('/api/')) return
    count++
    try {
      bytes += (await req.sizes()).responseBodySize
    } catch {}
  }
  page.on('requestfinished', on)
  return {
    take() {
      page.off('requestfinished', on)
      return { apiRequests: count, apiKB: Math.round(bytes / 102.4) / 10 }
    },
  }
}

async function ready(page: Page, timeout = 20_000) {
  await page.locator('main[data-ready]').first().waitFor({ state: 'attached', timeout })
  await page.waitForLoadState('networkidle').catch(() => {})
}

/** The lecture's card on Home: the Continue card at the top (3.2), or before it the list under Where was I. */
function whereCard(page: Page) {
  return page
    .getByRole('region', { name: /^(Continue reading|Продължи с четенето)$/ })
    .or(page.getByRole('list', { name: /Viewed|Continue|recently/i }))
    .first()
    .getByRole('link', { name: /The two-body problem/ })
    .first()
}

/** Where a target sits relative to the viewport, in viewport heights (0 = visible now). */
async function screensAway(page: Page, target: Locator) {
  const box = await target.boundingBox()
  const vh = page.viewportSize()?.height ?? 800
  if (!box) return Number.NaN
  // Under the sticky header or the lecture's tools (sticky and above it, across its width) is not on screen.
  const { covered, inside } = await target.evaluate((t) => {
    const r = t.getBoundingClientRect()
    const bars = [...document.querySelectorAll<HTMLElement>('header, nav')].filter((e) => {
      const b = e.getBoundingClientRect()
      return getComputedStyle(e).position === 'sticky' && b.top < 200 && b.left < r.right && b.right > r.left
    })
    return {
      covered: Math.max(0, ...bars.map((e) => e.getBoundingClientRect().bottom)),
      inside: bars.some((e) => e.contains(t)),
    }
  })
  if (box.y >= (inside ? 0 : covered - 2) && box.y < vh) return 0
  return Math.round((Math.abs(box.y) / vh) * 10) / 10
}

async function signUp(page: Page, name: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`audit-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await page.waitForURL('/')
}

type Seed = { courseId: string; lecture1: string; lecture2: string; calcId: string; planId: string }

/** A course with two lectures, their originals (one image-only), a long page, a calculator, a question and a plan. */
async function seed(page: Page): Promise<Seed> {
  const post = async <T>(url: string, data: unknown) => {
    const r = await page.request.post(url, { data })
    if (!r.ok()) throw new Error(`${url}: ${r.status()} ${await r.text()}`)
    return (await r.json()) as T
  }
  const { id: courseId } = await post<{ id: string }>('/api/courses', { name: 'Orbital mechanics' })
  const lecture1 = (
    await post<{ id: string }>('/api/pages', {
      courseId,
      title: 'The two-body problem',
      type: 'lecture',
      lectureNumber: 1,
      content: longLecture(),
    })
  ).id
  const lecture2 = (
    await post<{ id: string }>('/api/pages', {
      courseId,
      title: 'Orbital transfers',
      type: 'lecture',
      lectureNumber: 2,
      content: {
        type: 'doc',
        content: [h2('Hohmann transfer'), p(text('Two burns between circular orbits.'))],
      },
    })
  ).id
  const upload = async (lectureNumber: number, name: string, buffer: Buffer) => {
    const r = await page.request.post('/api/files', {
      params: { courseId },
      multipart: {
        lectureNumber: String(lectureNumber),
        files: { name, mimeType: 'application/pdf', buffer },
      },
    })
    if (!r.ok()) throw new Error(`upload ${name}: ${r.status()} ${await r.text()}`)
  }
  await upload(1, 'lecture-01-two-body.pdf', textPdf(['The two-body problem', 'Specific energy', 'Vis-viva']))
  await upload(2, 'lecture-02-transfers-scanned.pdf', imageOnlyPdf())
  const calcId = (
    await post<{ id: string }>('/api/calculators', {
      courseId,
      lectureNumber: 1,
      spec: {
        version: 1,
        name: 'Circular speed',
        inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 42000 }],
        constants: { mu: 398600.4418 },
        outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
      },
    })
  ).id
  await post('/api/lectures/course-questions', {
    pageId: lecture1,
    question: 'What does the sign of the specific energy tell you about an orbit?',
    answer: 'Negative: closed (ellipse); zero: parabola; positive: hyperbola.',
  })
  const { plan } = await post<{ plan: { id: string } }>('/api/study/plans/import', {
    courseId,
    plan: {
      format: 'notecyclopedia-exam-plan',
      version: 1,
      title: 'Orbital mechanics exam',
      examDate: '2099-01-01',
      days: [
        {
          date: appToday(),
          items: [
            { focus: 'Reread specific energy', page: { id: lecture1, title: 'The two-body problem' } },
            { focus: 'Practise lecture 1', lectureNumber: 1 },
          ],
        },
      ],
    },
  })
  // Reading history: lecture 2 yesterday, lecture 1 most recently.
  await page.request.post(`/api/pages/${lecture2}/visit`)
  await page.request.post(`/api/pages/${lecture1}/visit`)
  return { courseId, lecture1, lecture2, calcId, planId: plan.id }
}

/** Every heading on a screen, with whether it is visible without scrolling. */
async function sections(page: Page) {
  const vh = page.viewportSize()?.height ?? 800
  return page.locator('main h2, main h3').evaluateAll(
    (els, height) =>
      els.map((e) => {
        const r = e.getBoundingClientRect()
        return {
          level: e.tagName,
          text: (e.textContent ?? '').trim(),
          top: Math.round(r.top + scrollY),
          aboveFold: r.top < height,
        }
      }),
    vh,
  )
}

/**
 * From wherever a page opened, what it takes to get to the passage: nothing if it is on screen, one tap if the page
 * offers to continue there, otherwise scrolling.
 */
async function reachPassage(page: Page, shot?: string) {
  const passage = page.getByRole('heading', { name: PASSAGE })
  const away = await screensAway(page, passage)
  if (away === 0) return { actions: 0, screens: 0, note: 'passage on screen' }
  const offer = page.getByRole('region', { name: /^Continue at/ })
  if (await offer.isVisible()) {
    const label = (await offer.getAttribute('aria-label')) ?? ''
    if (shot) {
      await page.screenshot({ path: path.join(out, `${shot}.png`) })
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'))
      await page.screenshot({ path: path.join(out, `${shot}-dark.png`) })
      await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'))
    }
    await offer.getByRole('button', { name: label }).click()
    const after = await screensAway(page, passage)
    return {
      actions: 1,
      screens: 0,
      note: `“${label}” offered; after one tap the passage is ${after === 0 ? 'on screen' : `${after} screens away`}`,
    }
  }
  return { actions: 1, screens: away, note: `passage lost: ${away} screens to scroll` }
}

async function walk(browser: Browser, vp: ViewportName) {
  const context = await browser.newContext({ viewport: viewports[vp], timezoneId: 'Europe/Sofia' })
  const page = await context.newPage()
  const record = (s: Omit<Step, 'viewport' | 'journey'>) =>
    steps.push({ viewport: vp, journey: 'returning reader', ...s })
  const shot = (name: string, fullPage = false) =>
    page.screenshot({ path: path.join(out, `${vp}-${name}.png`), fullPage })

  await signUp(page, 'Returning student')
  const s = await seed(page)

  // 1. Home, as a returning reader with revision due.
  let m = apiMeter(page)
  let t0 = Date.now()
  await page.goto('/')
  await ready(page)
  record({ step: 'open Home', actions: 1, screensScrolled: 0, ...m.take(), ms: Date.now() - t0, notes: [] })
  await shot('home')
  await shot('home-full', true)
  findings[`${vp}.homeSections`] = await sections(page)
  findings[`${vp}.homeHeight`] = await page.evaluate(() => document.documentElement.scrollHeight)

  // 2. Continue reading: the lecture from Where was I.
  const card = whereCard(page)
  const cardAway = await screensAway(page, card)
  m = apiMeter(page)
  t0 = Date.now()
  await card.click()
  await page.waitForURL(`**/pages/${s.lecture1}`)
  await ready(page)
  record({
    step: 'open the lecture from Where was I',
    actions: 1 + (cardAway > 0 ? 1 : 0),
    screensScrolled: cardAway,
    ...m.take(),
    ms: Date.now() - t0,
    notes: [`Where was I card ${cardAway === 0 ? 'visible' : `${cardAway} screens down`}`],
  })

  // 3. Read halfway down, to the hard passage.
  const passage = page.getByRole('heading', { name: PASSAGE })
  const passageAway = await screensAway(page, passage)
  // Scrolled with the wheel, as a reader does, then read for a moment there.
  const size = viewports[vp]
  await page.mouse.move(size.width / 2, size.height / 2)
  await page.mouse.wheel(0, 300)
  // The passage's heading near the top of the screen, its text below: reading section 9.
  await passage.evaluate((h) => h.scrollIntoView({ block: 'start' }))
  const readingY = await page.evaluate(() => scrollY)
  await page.waitForTimeout(4000)
  record({
    step: 'scroll to the passage',
    actions: 1,
    screensScrolled: passageAway,
    apiRequests: 0,
    apiKB: 0,
    ms: 0,
    notes: [
      `passage at ${readingY}px of ${await page.evaluate(() => document.documentElement.scrollHeight)}px`,
    ],
  })
  await shot('passage')

  // 4. Compare with the original slides.
  // The lecture's tools at the top of the screen, when the page has them (Phase 3.4); else the links in the page.
  const tools = page.getByRole('navigation', { name: /^This lecture/ })
  const fromTools = async (name: string | RegExp) => {
    const link = tools.getByRole('link', { name })
    return (await link.count()) && (await screensAway(page, link.first())) === 0 ? link.first() : null
  }
  const original = (await fromTools(/^Original/)) ?? page.getByRole('link', { name: /^Original:/ }).first()
  const originalAway = await screensAway(page, original)
  const before = page.url()
  const href = (await original.getAttribute('href')) ?? ''
  const target = await original.getAttribute('target')
  const head = await page.request.get(href)
  // Headless Chromium downloads PDFs instead of showing them, so the tab itself is not opened here.
  const notes4 = [
    `original link ${originalAway === 0 ? 'on screen' : `${originalAway} screens away (page header only)`}${(await tools.count()) ? ' (lecture tools)' : ''}`,
    `target=${target}; ${head.headers()['content-type']}; ${head.headers()['content-disposition'] ?? 'no disposition'}`,
  ]
  notes4.push(`same URL: ${page.url() === before}; the page stays open behind the new tab`)
  record({
    step: 'compare the original',
    // scroll to the header (if needed), open, close the tab, scroll back (if needed)
    actions: (originalAway > 0 ? 2 : 0) + 2,
    screensScrolled: originalAway * 2,
    apiRequests: 0,
    apiKB: 0,
    ms: 0,
    notes: notes4,
  })
  await page.evaluate((y) => window.scrollTo(0, y), readingY)

  // 5. Try a related problem: the lecture's calculator, from the page.
  const calcLink =
    (await fromTools('Circular speed')) ??
    page
      .getByRole('region', { name: /Connected/ })
      .getByRole('link', { name: 'Circular speed' })
      .first()
  const calcAway = await screensAway(page, calcLink)
  m = apiMeter(page)
  t0 = Date.now()
  await calcLink.click()
  await page.waitForURL(`**/calculators/${s.calcId}**`)
  await ready(page)
  const notes5 = [`calculator link ${calcAway === 0 ? 'on screen' : `${calcAway} screens away`}`]
  let problemActions = 0
  let problem = page.getByRole('region', { name: 'Practice problem' })
  if (!(await problem.count())) {
    const open = page.getByRole('button', { name: /Practice problem|A problem like this/i }).first()
    if (await open.count()) {
      notes5.push(`practice problem behind a button: “${(await open.textContent())?.trim()}”`)
      await open.click()
      problemActions++
      problem = page.getByRole('region', { name: 'Practice problem' })
    }
  }
  const problemAway = (await problem.count()) ? await screensAway(page, problem.first()) : Number.NaN
  notes5.push(
    `practice problem ${Number.isNaN(problemAway) ? 'not found' : problemAway === 0 ? 'on screen' : `${problemAway} screens down`}`,
  )
  let wrong = false
  if (await problem.count()) {
    await problem.first().scrollIntoViewIfNeeded()
    await problem.first().getByLabel('Speed').fill('1')
    await problem.first().getByRole('button', { name: 'Check my answers' }).click()
    wrong = true
    notes5.push('answered wrong on purpose')
  }
  await shot('problem')
  record({
    step: 'try a related problem and get it wrong',
    actions: (calcAway > 0 ? 1 : 0) + 1 + problemActions + (problemAway > 0 ? 1 : 0) + 2,
    screensScrolled: (calcAway || 0) + (problemAway || 0),
    ...m.take(),
    ms: Date.now() - t0,
    notes: notes5,
  })

  // 6. Back to the passage with the browser's Back.
  m = apiMeter(page)
  t0 = Date.now()
  await page.goBack()
  await page.waitForURL(`**/pages/${s.lecture1}`)
  await ready(page)
  await page.waitForTimeout(500)
  const yBack = await page.evaluate(() => scrollY)
  const back = await reachPassage(page, `${vp}-continue-after-back`)
  record({
    step: 'Back to the passage',
    actions: 1 + back.actions,
    screensScrolled: back.screens,
    ...m.take(),
    ms: Date.now() - t0,
    notes: [`scroll after Back: ${yBack}px (was ${readingY}px)`, back.note],
  })

  // 7. Leave, come back later: a new tab on Home.
  await page.close()
  const later = await context.newPage()
  m = apiMeter(later)
  t0 = Date.now()
  await later.goto('/')
  await ready(later)
  const laterRecord = { ...m.take(), ms: Date.now() - t0 }
  await later.screenshot({ path: path.join(out, `${vp}-home-later.png`) })
  const picks = later.getByRole('region', { name: 'Suggested for today' })
  findings[`${vp}.picksAfterMistake`] = (await picks.count())
    ? (await picks.innerText()).split('\n').slice(0, 12)
    : 'none'
  const today = later.getByRole('region', { name: /Today|revision/i }).first()
  findings[`${vp}.todayRevision`] = (await today.count())
    ? (await today.innerText()).split('\n').slice(0, 10)
    : 'none'
  const card2 = whereCard(later)
  const card2Away = await screensAway(later, card2)
  const card2Text = (await card2.innerText()).replace(/\s+/g, ' ')
  await card2.click()
  await later.waitForURL(new RegExp(`/pages/${s.lecture1}`))
  await ready(later)
  await later.waitForTimeout(500)
  const again = await reachPassage(later)
  steps.push({
    viewport: vp,
    journey: 'returning reader',
    step: 'come back later: Home → the passage',
    actions: (card2Away > 0 ? 1 : 0) + 1 + again.actions,
    screensScrolled: (card2Away || 0) + again.screens,
    ...laterRecord,
    notes: [
      `Where was I card ${card2Away === 0 ? 'visible' : `${card2Away} screens down`}: “${card2Text}”`,
      `opened at ${new URL(later.url()).hash ? 'the heading in its link' : 'the top'}`,
      again.note,
    ],
  })

  // 8. Retry the mistake from Home.
  await later.goto('/')
  await ready(later)
  const retryCandidates = await later
    .locator('main a, main button')
    .evaluateAll((els) =>
      els
        .map((e) => (e.textContent ?? '').trim().replace(/\s+/g, ' '))
        .filter((t) => /practi|retry|again|problem|quiz/i.test(t)),
    )
  findings[`${vp}.retryFromHome`] = retryCandidates
  steps.push({
    viewport: vp,
    journey: 'returning reader',
    step: 'retry the mistake from Home',
    actions: Number.NaN,
    screensScrolled: Number.NaN,
    apiRequests: 0,
    apiKB: 0,
    ms: 0,
    notes: [
      wrong
        ? `Home offers: ${retryCandidates.join(' | ') || 'nothing about practice'}`
        : 'no mistake was made',
    ],
  })

  // Where can one lecture be practised? Every link or button that offers it, screen by screen.
  if (vp === 'desktop') {
    const offers: Record<string, string[]> = {}
    const screens: Record<string, string> = {
      Home: '/',
      Practise: '/practise',
      'Exam prep': '/study',
      Lectures: '/lectures',
      Course: `/courses/${s.courseId}`,
      'Lecture page': `/pages/${s.lecture1}`,
      Calculator: `/calculators/${s.calcId}`,
      Plan: `/study/${s.planId}`,
      'Daily questions': '/daily',
    }
    for (const [name, url] of Object.entries(screens)) {
      await later.goto(url)
      await ready(later).catch(() => {})
      offers[name] = await later
        .locator('main a, main button')
        .evaluateAll((els) =>
          els
            .map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' '))
            .filter((t) => /practi|quiz|question|mock|problem/i.test(t)),
        )
    }
    findings.practiseOffers = offers
    findings.sidebar = await later
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link')
      .evaluateAll((els) => els.map((e) => (e.textContent ?? '').trim()))
    findings.originalStatuses = await (
      await later.request.get('/api/files', { params: { courseId: s.courseId } })
    ).json()
  }

  // States on Home: slow and failing reading history, keyboard order and Bulgarian.
  await later.route('**/api/study/where', async (r) => {
    await new Promise((res) => setTimeout(res, 3000))
    await r.continue().catch(() => {})
  })
  await later.goto('/', { waitUntil: 'domcontentloaded' })
  await later.waitForTimeout(1200)
  await later.screenshot({ path: path.join(out, `${vp}-home-slow-history.png`) })
  await later.waitForTimeout(2500)
  await later.unroute('**/api/study/where')
  await later.route('**/api/study/where', (r) =>
    r.fulfill({ status: 500, body: '{"error":"Synthetic failure"}' }),
  )
  await later.goto('/')
  await later.waitForTimeout(1500)
  await later.screenshot({ path: path.join(out, `${vp}-home-history-error.png`) })
  await later.unroute('**/api/study/where')

  await later.goto('/')
  await ready(later)
  const focus: string[] = []
  for (let i = 0; i < 14; i++) {
    await later.keyboard.press('Tab')
    focus.push(
      await later.evaluate(() => {
        const e = document.activeElement as HTMLElement | null
        return `${e?.tagName.toLowerCase()}: ${(e?.getAttribute('aria-label') || e?.textContent || '').trim().slice(0, 40)}`
      }),
    )
  }
  findings[`${vp}.homeTabOrder`] = focus

  await later.evaluate(() => localStorage.setItem('nc.lang', 'bg'))
  await later.goto('/')
  await ready(later)
  await later.screenshot({ path: path.join(out, `${vp}-home-bg.png`) })
  findings[`${vp}.homeOverflowBg`] = await later.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  )
  await later.goto(`/pages/${s.lecture1}`)
  await ready(later)
  findings[`${vp}.pageOverflowBg`] = await later.evaluate(
    () => document.documentElement.scrollWidth - innerWidth,
  )
  await later
    .getByText('Vis-viva and energy in one line')
    .first()
    .scrollIntoViewIfNeeded()
    .catch(() => {})
  await later.screenshot({ path: path.join(out, `${vp}-wide-equation-bg.png`) })

  await context.close()
}

async function fresh(browser: Browser, vp: ViewportName) {
  const context = await browser.newContext({ viewport: viewports[vp], timezoneId: 'Europe/Sofia' })
  const page = await context.newPage()
  await signUp(page, 'New student')
  const m = apiMeter(page)
  const t0 = Date.now()
  await page.goto('/')
  await ready(page)
  steps.push({
    viewport: vp,
    journey: 'fresh account',
    step: 'open Home',
    actions: 1,
    screensScrolled: 0,
    ...m.take(),
    ms: Date.now() - t0,
    notes: [],
  })
  findings[`${vp}.freshHomeSections`] = await sections(page)
  const setup = page.getByRole('button', { name: /Create a course|New course|Import/i }).first()
  findings[`${vp}.freshSetupAway`] = (await setup.count()) ? await screensAway(page, setup) : 'none'
  await page.screenshot({ path: path.join(out, `${vp}-fresh-home.png`), fullPage: true })
  await context.close()
}

test('Phase 3.1 daily study walkthrough', async ({ browser }) => {
  for (const vp of Object.keys(viewports) as ViewportName[]) {
    await fresh(browser, vp)
    await walk(browser, vp)
  }
  writeFileSync(path.join(out, 'metrics.json'), JSON.stringify({ steps, findings }, null, 2))
  console.table(
    steps.map((s) => ({
      vp: s.viewport,
      journey: s.journey,
      step: s.step,
      actions: s.actions,
      screens: s.screensScrolled,
      api: s.apiRequests,
      kB: s.apiKB,
      ms: s.ms,
    })),
  )
})
