import { expect, test } from '@playwright/test'

// No AI: today's suggestions are answered here; the lecture card and its lists are real.
test('Home suggests what to study, quietly; lecture cards keep long lists folded', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Card reader')
  await page.getByLabel('Email').fill(`cards-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const courseId = (
    (await (await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })).json()) as {
      id: string
    }
  ).id
  for (let i = 1; i <= 6; i++)
    await page.request.post('/api/pages', {
      data: {
        courseId,
        title: `Part ${i}`,
        type: 'note',
        lectureNumber: 1,
        content: { type: 'doc', content: [] },
      },
    })
  await page.request.post('/api/files', {
    params: { courseId },
    multipart: {
      lectureNumber: '1',
      files: { name: 'lecture-1.txt', mimeType: 'text/plain', buffer: Buffer.from('Kepler orbits: slides') },
    },
  })

  // Nothing to suggest: Home says nothing about it.
  const pick = { courseId, courseName: 'Astrodynamics', lectureNumber: 1, pageId: null, examDate: null }
  let picks: object[] = []
  await page.route('**/api/study/picks', (route) => route.fulfill({ json: picks }))
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Where was I' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Suggested for today' })).toHaveCount(0)

  // Two marked Not yet: the lecture, why, and a link to practise it.
  picks = [
    { ...pick, kind: 'missed', count: 2 },
    ...[2, 3, 4].map((n) => ({ ...pick, lectureNumber: n, kind: 'unrated', count: 1 })),
  ]
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Suggested for today' })).toBeVisible()
  await expect(page.getByText('2 questions marked “Not yet”.')).toBeVisible()
  // Home keeps to three; the rest are on Practise.
  await expect(page.getByText('1 saved question not tried yet.')).toHaveCount(2)
  await expect(page.getByRole('link', { name: '1 more in Practise' })).toBeVisible()
  // Suggestions come before where you left off on a wide screen, after it on a phone.
  const suggested = page.getByRole('heading', { name: 'Suggested for today' })
  const where = page.getByRole('heading', { name: 'Where was I' })
  const top = async (l: typeof where) => (await l.boundingBox())?.y ?? Number.NaN
  expect(await top(suggested)).toBeLessThan(await top(where))
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(async () => expect(await top(where)).toBeLessThan(await top(suggested))).toPass()
  const allPages = page.getByRole('link', { name: 'All pages', exact: true })
  // Below the suggestions on a phone; once scrolled to, the floating symbols button must not cover it.
  await allPages.scrollIntoViewIfNeeded()
  await expect(allPages).toBeInViewport()
  expect(
    await allPages.evaluate((link) => {
      const box = link.getBoundingClientRect()
      return [box.left + 2, box.left + box.width / 2, box.right - 2].every((x) =>
        link.contains(document.elementFromPoint(x, box.bottom - 2)),
      )
    }),
  ).toBe(true)
  await page.getByRole('button', { name: 'Math symbols' }).click()
  await expect(page.getByRole('heading', { name: 'Math symbol cheatsheet' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Math symbols' })).toBeFocused()
  if (desktop) await page.setViewportSize(desktop)
  await page.getByRole('link', { name: 'Practise: Lecture 1, Astrodynamics' }).click()
  await expect(page).toHaveURL(new RegExp(`/practise\\?courseId=${courseId}&lecture=1`))

  // The lecture card shows four parts and folds the rest.
  await page.goto('/lectures')
  const card = page.getByRole('listitem', { name: 'Lecture 1' })
  const parts = card.getByRole('link', { name: /^Part \d$/ })
  await expect(parts.filter({ visible: true })).toHaveCount(4)
  await card.getByText('2 more').click()
  await expect(parts.filter({ visible: true })).toHaveCount(6)
})
