import { expect, test } from './fixtures'

// A scanned original is read without error but yields no text: the uploads list says so, and offers no article draft.
test('an upload with no text found says so, and offers no article', async ({ page }, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Scanned slides user')
  await page.getByLabel('Email').fill(`no-text-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (
    await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })
  ).json()) as { id: string }
  for (const [name, n] of [
    ['lecture-1-kepler.pdf', '1'],
    ['lecture-2-scanned.pdf', '2'],
  ])
    expect(
      (
        await page.request.post(`/api/files?courseId=${course.id}`, {
          multipart: {
            lectureNumber: n,
            files: { name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') },
          },
        })
      ).ok(),
    ).toBeTruthy()

  // Background jobs are off in tests, so uploads stay queued: the list reports them as read, the scan without text.
  await page.route(/\/api\/files(\?|$)/, async (route) => {
    const files = (await (await route.fetch()).json()) as { name: string }[]
    await route.fulfill({
      json: files.map((f) => ({ ...f, status: 'indexed', noText: f.name.includes('scanned') })),
    })
  })

  for (const size of [
    { width: 1280, height: 800 },
    { width: 360, height: 740 },
  ]) {
    await page.setViewportSize(size)
    await page.goto('/files')
    const scanned = page.getByRole('row').filter({ hasText: 'lecture-2-scanned.pdf' })
    const read = page.getByRole('row').filter({ hasText: 'lecture-1-kepler.pdf' })
    await expect(scanned.getByText('No text found')).toBeVisible()
    await expect(scanned.getByText('No text found')).toHaveAttribute('title', /scanned pages/)
    // The reason is under the name, on screen even where the table scrolls sideways.
    const reason = scanned.getByText(/^No text could be read from this file/)
    // Scrolled down only, as a reader would: nothing scrolled sideways.
    await reason.evaluate((el) => window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 200))
    await expect(reason).toBeInViewport({ ratio: 0.9 })
    await expect(scanned.getByRole('button', { name: 'Create wiki article' })).toHaveCount(0)
    await expect(read.getByText('Indexed')).toBeVisible()
    await expect(read.getByRole('button', { name: 'Create wiki article' })).toBeVisible()
    await page.screenshot({ path: testInfo.outputPath(`uploads-${size.width}.png`), fullPage: true })

    // Home's recent files say the same.
    await page.goto('/')
    await expect(
      page.getByRole('region', { name: 'Recent source files' }).getByText('No text found'),
    ).toBeVisible()
  }
})
