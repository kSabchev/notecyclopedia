import { expect, test } from '@playwright/test'

const text = (t: string) => ({ type: 'text', text: t })
const h = (id: string, t: string, level = 2) => ({
  type: 'heading',
  attrs: { id, level },
  content: [text(t)],
})

// No AI: the overview is assembled from the notes.
test('course overview: concepts, formulas and notation by lecture, at three levels, with stars', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Overviewer')
  await page.getByLabel('Email').fill(`overview-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const course = await post<{ id: string }>('/api/courses', { name: 'Astrodynamics' })
  const create = (title: string, lectureNumber: number | null, content: unknown[]) =>
    post<{ id: string }>('/api/pages', {
      courseId: course.id,
      title,
      type: 'lecture',
      lectureNumber,
      content: { type: 'doc', content },
    })
  await create('Kepler orbits', 1, [
    h('h-ellipse', 'Ellipse'),
    {
      type: 'paragraph',
      content: [
        text('An orbit is an ellipse with eccentricity '),
        { type: 'mathInline', attrs: { latex: 'e < 1' } },
        text('. The body sits at a focus.'),
      ],
    },
    h('h-detail', 'Focal distance', 3),
    { type: 'paragraph', content: [text('The focus is ae from the centre.')] },
    {
      type: 'formula',
      attrs: { id: 'f-orbit', latex: 'r = \\frac{p}{1 + e\\cos\\nu}', label: 'Orbit equation' },
    },
    { type: 'formula', attrs: { id: 'f-raw', latex: 'p = a(1 - e^2)' } },
  ])
  await create('Hohmann transfers', 2, [
    h('h-transfer', 'Transfer ellipse'),
    { type: 'paragraph', content: [text('Two burns move between circular orbits.')] },
  ])
  await post('/api/calculators', {
    courseId: course.id,
    lectureNumber: 1,
    spec: {
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Orbit radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600.4418 },
      constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
    },
  })

  const metric = await post<{ id: string }>('/api/calculators', {
    courseId: course.id,
    lectureNumber: 2,
    spec: {
      version: 1,
      name: 'Orbit diameter',
      inputs: [{ key: 'r', label: 'Orbit radius', unit: 'm', default: 7000000 }],
      outputs: [{ key: 'd', label: 'Diameter', unit: 'm', expr: '2*r' }],
    },
  })
  const geometry = await create('Transfer geometry', 2, [
    h('h-second', 'Ellipse'),
    { type: 'paragraph', content: [text('An ellipse has two foci.')] },
  ])
  // From the course, the Overview button.
  await page.goto(`/courses/${course.id}`)
  await page.getByRole('link', { name: 'Overview' }).click()
  await expect(page.getByRole('heading', { name: 'Astrodynamics: overview' })).toBeVisible()
  const start = page.getByRole('navigation', { name: 'Start here' })
  await expect(start.getByRole('link', { name: 'Lecture 1' })).toBeVisible()
  await expect(start.getByText('Kepler orbits · concepts: 2 · formulas: 2')).toBeVisible()

  const compare = page.locator('details').filter({ hasText: 'Compare notation' })
  await compare.locator('summary').click()
  await expect(compare.getByText('r · Different units')).toBeVisible()
  await expect(compare.getByText('Ellipse · Different wording')).toBeVisible()
  await expect(compare.getByRole('link', { name: 'Orbit diameter' })).toHaveAttribute(
    'href',
    `/calculators/${metric.id}`,
  )
  await expect(compare.getByRole('link', { name: 'Transfer geometry' })).toHaveAttribute(
    'href',
    `/pages/${geometry.id}#h-second`,
  )
  await expect(compare.locator('.katex').first()).toBeVisible()
  await compare.screenshot({ path: test.info().outputPath('notation-desktop.png') })
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await compare.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await compare.screenshot({ path: test.info().outputPath('notation.png') })
  if (desktop) await page.setViewportSize(desktop)
  await compare.locator('summary').click()

  // Exam (the default): top-level concepts with their first sentence, labelled formulas, notation.
  const one = page.getByRole('region', { name: 'Lecture 1' })
  await expect(one.getByRole('link', { name: 'Ellipse' })).toHaveAttribute('href', /#h-ellipse$/)
  await expect(one.getByText('An orbit is an ellipse with eccentricity')).toBeVisible()
  await expect(one.locator('.katex').first()).toBeVisible()
  await expect(one.getByText('The body sits at a focus')).toHaveCount(0)
  await expect(one.getByRole('link', { name: 'Focal distance' })).toHaveCount(0)
  await expect(one.getByText('Orbit equation')).toBeVisible()
  // The unlabelled formula is left out, with a prompt to label it.
  await expect(one.getByText('Formulas without a label: 1.')).toBeVisible()
  await expect(one.getByRole('link', { name: 'Add a label in “Kepler orbits”' })).toBeVisible()
  const notation = one.getByRole('table', { name: 'Notation' })
  await expect(notation.getByRole('row', { name: /μ Gravitational parameter km³\/s²/ })).toBeVisible()
  await expect(notation.getByRole('row', { name: /r Orbit radius km/ })).toBeVisible()

  // Everything: subsections and every formula.
  await page.getByRole('radio', { name: 'Everything' }).click()
  await expect(one.getByRole('link', { name: 'Focal distance' })).toBeVisible()
  await expect(
    one.getByRole('list', { name: 'Pages' }).getByRole('link', { name: 'Kepler orbits' }),
  ).toBeVisible()

  // One minute: only what is starred or pinned. Star a concept and pin a formula; both are kept.
  await page.getByRole('radio', { name: '1 minute' }).click()
  await expect(page.getByText('Nothing is marked as key yet.')).toBeVisible()
  await expect(one.getByText('Nothing marked as key in this lecture.')).toBeVisible()
  await page.getByRole('radio', { name: 'Exam' }).click()
  await one.getByRole('button', { name: 'Mark “Ellipse” as a key concept' }).click()
  await one.getByRole('button', { name: 'Pin to home' }).first().click()
  await page.getByRole('radio', { name: '1 minute' }).click()
  await expect(one.getByRole('link', { name: 'Ellipse' })).toBeVisible()
  await expect(one.getByText('Orbit equation')).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Lecture 2' }).getByText('Nothing marked as key'),
  ).toBeVisible()
  await page.reload()
  await expect(one.getByRole('button', { name: 'Remove the key-concept star from “Ellipse”' })).toBeVisible()
  await expect(one.getByText('Orbit equation')).toBeVisible()

  // In print, only the sheet: no controls, no prompts.
  await page.getByRole('radio', { name: 'Exam' }).click()
  await page.emulateMedia({ media: 'print' })
  await expect(compare).toBeHidden()
  await expect(page.getByRole('radio', { name: 'Exam' })).toBeHidden()
  await expect(one.getByText('Formulas without a label: 1.')).toBeHidden()
  await expect(one.getByText('Orbit equation')).toBeVisible()
})

// The AI part, with Claude's answer stubbed: made on request, marked as AI, kept, and outdated once the pages change.
test('course overview: AI summaries on request, kept until the pages change', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Summariser')
  await page.getByLabel('Email').fill(`summary-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  await page.request.post('/api/pages', {
    data: {
      courseId: course.id,
      title: 'Kepler orbits',
      type: 'lecture',
      lectureNumber: 1,
      content: { type: 'doc', content: [h('h-ellipse', 'Ellipse')] },
    },
  })
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  const made = {
    gist: 'Orbits are conic sections with the body at a focus.',
    points: ['An ellipse has $e < 1$.', 'Energy fixes the semi-major axis.'],
    outdated: false,
    createdAt: new Date().toISOString(),
    usage: {
      models: ['claude-haiku-5-5'],
      inputTokens: 900,
      outputTokens: 120,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      costUsd: 0.00015,
    },
  }
  let asked = 0
  await page.route('**/api/overview/*/summaries', (route) => {
    asked++
    return route.fulfill({ json: made })
  })

  await page.goto(`/courses/${course.id}/overview`)
  await expect(page.getByRole('navigation', { name: 'Start here' })).toBeVisible()
  await expect(page.getByText(/Compare notation/)).toHaveCount(0)
  const one = page.getByRole('region', { name: 'Lecture 1' })
  await one.getByRole('button', { name: 'Summarise with AI' }).click()
  const summary = one.getByRole('region', { name: 'Summary' })
  await expect(summary.getByText(made.gist)).toBeVisible()
  await expect(summary.getByText('Energy fixes the semi-major axis.')).toBeVisible()
  await expect(summary.locator('.katex')).toBeVisible()
  await expect(summary.getByText(/AI summary of the headings, first sentences and formulas/)).toBeVisible()
  expect(asked).toBe(1)
  // The course has its own; the one-minute view shows only the gist.
  await expect(page.getByRole('button', { name: 'Summarise the course with AI' })).toBeVisible()
  await page.getByRole('radio', { name: '1 minute' }).click()
  await expect(summary.getByText(made.gist)).toBeVisible()
  await expect(summary.getByText('Energy fixes the semi-major axis.')).toHaveCount(0)

  // Kept by the server: shown as outdated once the pages change, with a button to update it.
  await page.route('**/api/overview/*', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback()
    const response = await route.fetch()
    const body = await response.json()
    return route.fulfill({
      response,
      json: { ...body, summaries: { 'lecture:1': { ...made, outdated: true } } },
    })
  })
  await page.reload()
  await expect(summary.getByText('The pages have changed since this summary was made.')).toBeVisible()
  await summary.getByRole('button', { name: 'Update summary' }).click()
  await expect(summary.getByText('The pages have changed')).toHaveCount(0)
  expect(asked).toBe(2)
})
