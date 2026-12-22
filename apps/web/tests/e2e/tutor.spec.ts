import { expect, test } from '@playwright/test'

test('a saved page mistake is scoped to an explicit check, never auto-sent', async ({ page }, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Student')
  await page.getByLabel('Email').fill(`page-check-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const { id } = await (await page.request.post('/api/courses', { data: { name: 'Mechanics' } })).json()
  await page.goto(`/pages/new?courseId=${id}`)
  await page.locator('#page-title').fill('Circular motion')
  await page.getByLabel('Page content').fill('Measure radius from the centre.')
  await page.getByText('Common mistake', { exact: true }).click()
  await page.getByLabel('Mistake to look for').fill('Using altitude as orbital radius')
  const save = page.getByRole('button', { name: 'Save revision' })
  await expect(save).toBeDisabled()
  await page.getByLabel('Hint for retrying').fill('Draw the planet and mark its centre.')
  await page
    .locator('details[open]')
    .filter({ hasText: 'Common mistake' })
    .screenshot({ path: testInfo.outputPath('editor.png') })
  await save.click()
  await expect(page).toHaveURL(/\/pages\/[0-9a-f-]{36}$/)
  const pageId = page.url().split('/').pop()
  await page.reload()
  await page.getByRole('link', { name: 'Edit', exact: true }).click()
  await expect(page.getByLabel('Hint for retrying')).toHaveValue('Draw the planet and mark its centre.')
  await page.goto(`/pages/${pageId}`)
  const sent: unknown[] = []
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/ai/chat', (route) => {
    sent.push(route.request().postDataJSON())
    return route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: 'data: {"type":"text","text":"Measure from the centre."}\n\ndata: {"type":"done","messageId":"test"}\n\n',
    })
  })
  await page.setViewportSize({ width: 360, height: 800 })
  await page.getByRole('link', { name: 'Check my working' }).click()
  const source = page.getByRole('link', { name: /Check my working.*Circular motion/ })
  await expect(source).toBeVisible()
  await source.scrollIntoViewIfNeeded()
  await page.screenshot({ path: testInfo.outputPath('portal.png') })
  expect(sent).toHaveLength(0)
  await page.getByLabel('Message', { exact: true }).fill('I used the altitude as the radius.')
  await page.getByRole('button', { name: 'Check my working', exact: true }).click()
  await expect(page.getByText('Measure from the centre.', { exact: true })).toBeVisible()
  expect(sent).toEqual([expect.objectContaining({ mode: 'check', pageIds: [pageId] })])
})

// A 1×1 PNG, standing in for a photo of handwritten working.
const PHOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

const calculator = {
  version: 1,
  name: 'Circular orbit',
  inputs: [
    { key: 'r', label: 'Radius', unit: 'km', default: 42164 },
    { key: 'mu', label: 'Gravitational parameter', unit: 'km3/s2', default: 398600 },
  ],
  outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
}

// Claude is not called in tests: the chat stream is answered here, the rest of the app is real.
test('tutor mode sends a photo, shows a calculator run and its cost, and offers the next hint', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Tutor test user')
  await page.getByLabel('Email').fill(`tutor-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const sent: { mode: string; message: string; attachments?: { mediaType: string; data: string }[] }[] = []
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/ai/chat', async (route) => {
    sent.push(route.request().postDataJSON())
    const events = [
      { type: 'thread', threadId: crypto.randomUUID() },
      { type: 'citations', citations: [] },
      { type: 'text', text: sent.length === 1 ? 'Start from the balance of forces.' : 'Now solve for v.' },
      { type: 'widget', widget: { kind: 'calculator', spec: calculator, sourceCalculatorId: null } },
      {
        type: 'usage',
        usage: {
          models: ['claude-sonnet-5-5'],
          inputTokens: 1100,
          outputTokens: 550,
          cacheReadTokens: 2000,
          cacheWriteTokens: 0,
          costUsd: 0.0081,
        },
      },
      { type: 'done', messageId: crypto.randomUUID() },
    ]
    await route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
    })
  })

  await page.goto('/ai')
  await page.getByRole('tab', { name: 'Tutor' }).click()
  await page.getByLabel('Message').fill('Why is GEO speed about 3 km/s?')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'working.png', mimeType: 'image/png', buffer: PHOTO })
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Tutor', exact: true }).click()

  await expect(page.getByText('Start from the balance of forces.')).toBeVisible()
  expect(sent[0]?.mode).toBe('tutor')
  // The photo is sent as a downscaled JPEG and shown with the question.
  expect(sent[0]?.attachments?.[0]?.mediaType).toBe('image/jpeg')
  await expect(page.getByRole('img', { name: 'Photo 1' })).toBeVisible()
  await expect(page.getByText('Calculated with "Circular orbit"')).toBeVisible()
  await expect(page.getByText('= 3.075 km/s').first()).toBeVisible()
  await expect(
    page.getByText(/3,100 tokens in \(2,000 cached\) · 550 out · ≈ \$0\.0081/).first(),
  ).toBeVisible()
  // A hint is not a worked solution, so it is not offered as a calculator.
  await expect(page.getByRole('button', { name: 'Make a calculator from this' })).toHaveCount(0)

  await page.getByRole('button', { name: 'Next hint' }).click()
  await expect(page.getByText('Now solve for v.')).toBeVisible()
  expect(sent[1]?.message).toBe('Give me the next hint.')
  expect(sent[1]?.attachments).toEqual([])
  await page.screenshot({ path: testInfo.outputPath('tutor.png'), fullPage: true })

  // The full solution, once asked for, can become a reusable calculator.
  await page.getByRole('button', { name: 'Show full solution' }).click()
  await expect.poll(() => sent[2]?.message).toBe('Show me the full worked solution.')
  await expect(page.getByRole('button', { name: 'Make a calculator from this' })).toHaveCount(1)

  // A solution with two independent calculations becomes two calculators, stored with the answer.
  let built: { context: string; messageId?: string } | undefined
  await page.route('**/api/ai/calculator', async (route) => {
    built = route.request().postDataJSON()
    await route.fulfill({
      json: { calculators: [calculator, { ...calculator, name: 'Escape speed' }], failed: [] },
    })
  })
  await page.getByRole('button', { name: 'Make a calculator from this' }).click()
  await expect(page.getByRole('heading', { name: 'Escape speed' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Circular orbit' })).toBeVisible()
  expect(built?.messageId).toMatch(/^[0-9a-f-]{36}$/)
  expect(built?.context).toContain('Show me the full worked solution.')
  await expect(page.getByRole('button', { name: 'Make a calculator from this' })).toHaveCount(0)
})

test('a calculator from an answer about a page is saved with its course, lecture and page', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Calculator builder')
  await page.getByLabel('Email').fill(`builder-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const lecture = (await (
    await page.request.post('/api/pages', {
      data: { courseId: course.id, title: 'Circular orbits', type: 'lecture', lectureNumber: 2 },
    })
  ).json()) as { id: string }

  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/ai/chat', (route) =>
    route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: [
        { type: 'thread', threadId: crypto.randomUUID() },
        {
          type: 'citations',
          citations: [{ sourceType: 'page', sourceId: lecture.id, title: 'Circular orbits' }],
        },
        { type: 'text', text: 'One calculator from this page.' },
        { type: 'calculator', spec: calculator },
        { type: 'done', messageId: crypto.randomUUID() },
      ]
        .map((e) => `data: ${JSON.stringify(e)}\n\n`)
        .join(''),
    }),
  )
  await page.goto(`/ai?mode=calculator&pageId=${lecture.id}&q=Build%20calculators`)
  await expect(page.getByText('Saves to Orbits · Lecture 2 · “Circular orbits”')).toBeVisible()
  await page.getByRole('button', { name: 'Save to library' }).click()
  await page.getByRole('link', { name: 'Saved →' }).click()
  const id = page.url().split('/').at(-1)
  const saved = (await (await page.request.get(`/api/calculators/${id}`)).json()) as {
    origin: string
    courseId: string
    lectureNumber: number
    sourcePageId: string
  }
  expect(saved).toMatchObject({
    origin: 'ai',
    courseId: course.id,
    lectureNumber: 2,
    sourcePageId: lecture.id,
  })
})
