import { expect, test } from '@playwright/test'

// Claude is not called in tests: the plan and the parts are answered here, the rest of the app is real.
const partDraft = (n: number) => ({
  title: n === 0 ? 'Orbital mechanics' : `Ignored title ${n}`,
  tags: n === 0 ? ['orbits'] : ['orbits', `part-${n}`],
  rememberedAt: null,
  content: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: `Topic of part ${n + 1}` }] },
      { type: 'paragraph', content: [{ type: 'text', text: `What part ${n + 1} says.` }] },
    ],
  },
})

test('a long original is drafted in parts only after the user accepts, and the parts make one draft', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Long article user')
  await page.getByLabel('Email').fill(`article-parts-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })

  await page.goto('/files')
  await expect(page.getByLabel('Search uploads')).toBeVisible()
  await page.getByLabel('Upload to course').selectOption({ label: 'Astrodynamics' })
  await page.getByLabel('Original of lecture (optional)').fill('2')
  await page.locator('input[type="file"]').setInputFiles({
    name: 'lecture-2-long.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Orbital mechanics\n\nA long lecture.'),
  })
  await expect(page.getByRole('row').filter({ hasText: 'lecture-2-long.md' })).toBeVisible()
  // Background jobs are off in tests, so uploads stay queued: the list reports this one as indexed, as it would be.
  await page.route(/\/api\/files\?/, async (route) => {
    const files = (await (await route.fetch()).json()) as { status: string }[]
    await route.fulfill({ json: files.map((f) => ({ ...f, status: 'indexed' })) })
  })
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.route(/\/api\/files\/[^/]+\/article-plan/, (route) =>
    route.fulfill({
      json: { parts: 3, chars: 150_000, maxParts: 8, estimateUsd: 0.42, pageCount: null, pages: null },
    }),
  )
  const asked: { part: number; earlierHeadings: string[] }[] = []
  let release: () => void = () => {}
  const lastPart = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(/\/api\/files\/[^/]+\/article-draft/, async (route) => {
    const body = route.request().postDataJSON() as { part: number; earlierHeadings: string[] }
    asked.push(body)
    // The last part waits, so the progress can be seen.
    if (body.part === 2) await lastPart
    return route.fulfill({ json: partDraft(body.part) })
  })

  await page.goto('/lectures')
  const card = page.getByRole('listitem', { name: 'Lecture 2' })
  const start = card.getByRole('button', { name: 'Article from the original' })

  // The user is told how many parts and what they cost first; declining drafts nothing.
  await start.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Draft this file in 3 parts?')).toBeVisible()
  await expect(dialog.getByText(/about \$0\.42/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  await expect(dialog).toHaveCount(0)
  await expect(start).toBeEnabled()
  expect(asked).toHaveLength(0)

  // Accepted, the parts are drafted in order, each told the headings before it.
  await start.click()
  await page.getByRole('dialog').getByRole('button', { name: 'Draft in 3 parts' }).click()
  await expect(card.getByRole('status')).toHaveText('Drafting part 3 of 3…')
  release()
  await expect(page.getByText('Review article draft')).toBeVisible()
  expect(asked).toEqual([
    { part: 0, earlierHeadings: [] },
    { part: 1, earlierHeadings: ['Topic of part 1'] },
    { part: 2, earlierHeadings: ['Topic of part 1', 'Topic of part 2'] },
  ])

  // One draft: the first part's title, every part's sections in order.
  await expect(page.getByLabel('Title')).toHaveValue('Orbital mechanics')
  for (const n of [1, 2, 3]) await expect(page.getByText(`What part ${n} says.`)).toBeVisible()
})

test('an article from a PDF can be drafted from chosen pages, with the estimate following the choice', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('PDF pages user')
  await page.getByLabel('Email').fill(`article-pages-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })

  await page.goto('/files')
  await expect(page.getByLabel('Search uploads')).toBeVisible()
  await page.getByLabel('Upload to course').selectOption({ label: 'Astrodynamics' })
  await page.locator('input[type="file"]').setInputFiles({
    name: 'mission-guide.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  })
  const row = page.getByRole('row').filter({ hasText: 'mission-guide.pdf' })
  await expect(row).toBeVisible()
  await page.route(/\/api\/files\?/, async (route) => {
    const files = (await (await route.fetch()).json()) as { status: string }[]
    await route.fulfill({ json: files.map((f) => ({ ...f, status: 'indexed' })) })
  })
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  const planned: string[] = []
  await page.route(/\/api\/files\/[^/]+\/article-plan/, (route) => {
    const pages = new URL(route.request().url()).searchParams.get('pages') ?? ''
    planned.push(pages)
    if (pages === '50-20')
      return route.fulfill({
        status: 400,
        json: { error: '“50-20” runs backwards: write the first page first' },
      })
    return route.fulfill({
      json: pages
        ? { parts: 1, chars: 41_000, maxParts: 8, estimateUsd: 0.12, pageCount: 120, pages: '20–35, 37–42' }
        : { parts: 9, chars: 300_000, maxParts: 8, estimateUsd: 0.9, pageCount: 120, pages: null },
    })
  })
  const drafted: unknown[] = []
  await page.route(/\/api\/files\/[^/]+\/article-draft/, (route) => {
    drafted.push(route.request().postDataJSON())
    return route.fulfill({ json: partDraft(0) })
  })
  await page.reload()
  await row.getByRole('button', { name: 'Create wiki article' }).click()

  // The whole guide is too long: drafting waits for a choice of pages.
  const dialog = page.getByRole('dialog', { name: 'Article from mission-guide.pdf' })
  await expect(dialog.getByLabel('Pages (blank for all 120)')).toBeVisible()
  await expect(dialog.getByText(/it would take 9 parts, at most 8\. Choose fewer pages/)).toBeVisible()
  const draft = dialog.getByRole('button', { name: 'Draft article' })
  await expect(draft).toBeDisabled()

  // A choice that is not pages says why, and still cannot be drafted.
  await dialog.getByLabel(/^Pages/).fill('50-20')
  await expect(dialog.getByText('“50-20” runs backwards: write the first page first')).toBeVisible()
  await expect(draft).toBeDisabled()

  // Chosen pages: their size and cost, then one request with those pages.
  await dialog.getByLabel(/^Pages/).fill('20-35, 37-42')
  await expect(
    dialog.getByText(
      /Pages 20–35, 37–42\. About 41,000 characters, drafted in one request for about \$0\.12/,
    ),
  ).toBeVisible()
  await draft.click()
  await expect(page.getByText('Review article draft')).toBeVisible()
  expect(drafted).toEqual([{ pages: '20-35, 37-42' }])
  expect(planned).toEqual(['', '50-20', '20-35, 37-42'])
})
