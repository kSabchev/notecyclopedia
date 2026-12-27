import type { Page } from '@playwright/test'
import { expect, screenReady, test } from './fixtures'

const SECTIONS = Array.from({ length: 14 }, (_, i) => `${i + 1}. Section ${String.fromCharCode(65 + i)}`)
const PASSAGE = SECTIONS[8] as string
const text = (t: string) => ({ type: 'text', text: t })
const para = (t: string) => ({ type: 'paragraph', content: [text(t)] })
const heading = (t: string) => ({ type: 'heading', attrs: { level: 2 }, content: [text(t)] })
const filler = 'Two point masses attract each other along the line between them. '.repeat(12)
const sections = (titles: string[]) =>
  titles.flatMap((t) => [heading(t), para(filler), para(filler), para(filler)])

/** Scroll as a reader does (the wheel), so the page counts it as reading, and stop with `title` near the top. */
async function readAt(page: Page, title: string) {
  await page.mouse.move(600, 400)
  await page.mouse.wheel(0, 200)
  await page.evaluate((t) => {
    const h = [...document.querySelectorAll('h2')].find((e) => e.textContent === t)
    if (h) window.scrollTo(0, h.getBoundingClientRect().top + window.scrollY - 120)
  }, title)
}

const placeOnHome = async (page: Page, id: string) => {
  const where = (await (await page.request.get('/api/study/where')).json()) as {
    viewed: { id: string; place: { title: string } | null }[]
  }
  return where.viewed.find((v) => v.id === id)?.place?.title ?? null
}

// No AI: where the student reads is remembered by heading, after they stay there a moment.
test('continue reading at the heading where you left off', async ({ page }) => {
  // A long journey with about 7 s of deliberate waiting (the reading dwell, and checking that a quick visit does not
  // count). Alone it takes about 18 s; under a loaded machine it passed 30 s.
  test.slow()
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Reader')
  await page.getByLabel('Email').fill(`place-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const { id: courseId } = await post<{ id: string }>('/api/courses', { name: 'Orbital mechanics' })
  const lecture = await post<{
    id: string
    revision: number
    content: { content: { attrs?: { id?: string } }[] }
  }>('/api/pages', {
    courseId,
    title: 'The two-body problem',
    type: 'lecture',
    lectureNumber: 1,
    content: { type: 'doc', content: sections(SECTIONS) },
  })
  const ids = lecture.content.content.flatMap((n) => (n.attrs?.id ? [n.attrs.id] : []))
  const passage = page.getByRole('heading', { name: PASSAGE, exact: true })

  // A first visit offers nothing. Reading at the passage for a moment remembers it.
  await page.goto(`/pages/${lecture.id}`)
  await expect(page.getByRole('heading', { name: 'The two-body problem' })).toBeVisible()
  await expect(page.getByRole('region', { name: /^Continue at/ })).toHaveCount(0)
  await readAt(page, PASSAGE)
  await expect.poll(() => placeOnHome(page, lecture.id), { timeout: 10_000 }).toBe(PASSAGE)

  // Scrolling to the top and leaving at once is not reading there: the place stays.
  await page.mouse.wheel(0, -200)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.goto('/')
  await page.waitForTimeout(3500)
  expect(await placeOnHome(page, lecture.id)).toBe(PASSAGE)

  // Home: Continue, at the top, says where, and opens the page there.
  const card = page
    .getByRole('region', { name: 'Continue reading' })
    .getByRole('link', { name: /The two-body problem/ })
  await expect(card).toBeInViewport()
  await expect(card).toContainText(`Continue at “${PASSAGE}”`)
  await card.click()
  await screenReady(page, '/pages/$pageId')
  await expect(page).toHaveURL(new RegExp(`/pages/${lecture.id}#`))
  await expect(passage).toBeInViewport()
  await expect(page.getByRole('region', { name: /^Continue at/ })).toHaveCount(0)

  // Opened without a heading in the link (from a list, or after a restart): one tap goes back to the passage.
  await page.goto(`/pages/${lecture.id}`)
  const resume = page.getByRole('region', { name: `Continue at “${PASSAGE}”` })
  await expect(resume).toBeVisible()
  await expect(passage).not.toBeInViewport()
  await resume.getByRole('button', { name: `Continue at “${PASSAGE}”` }).click()
  await expect(passage).toBeInViewport()
  await expect(resume).toHaveCount(0)

  // It can be dismissed, and it is gone by itself once the reader scrolls to the passage.
  await page.goto(`/pages/${lecture.id}`)
  await resume.getByRole('button', { name: 'Stay here' }).click()
  await expect(resume).toHaveCount(0)
  await page.goto(`/pages/${lecture.id}`)
  await expect(resume).toBeVisible()
  await passage.scrollIntoViewIfNeeded()
  await expect(resume).toHaveCount(0)

  // A link to another heading wins over the remembered place.
  await page.goto(`/pages/${lecture.id}#${ids[2]}`)
  await expect(page.getByRole('heading', { name: SECTIONS[2] as string, exact: true })).toBeInViewport()
  await page.waitForTimeout(500)
  await expect(page.getByRole('region', { name: /^Continue at/ })).toHaveCount(0)

  // At phone width the offer fits the screen.
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto(`/pages/${lecture.id}`)
  await expect(resume).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 1280, height: 720 })

  // When the passage is removed, the page opens at the top and Home offers no place.
  const removed = await page.request.put(`/api/pages/${lecture.id}`, {
    data: {
      title: 'The two-body problem',
      type: 'lecture',
      lectureNumber: 1,
      tags: [],
      aiVisible: true,
      baseRevision: lecture.revision,
      // The same blocks with their ids, less the passage's heading and its three paragraphs.
      content: { type: 'doc', content: lecture.content.content.filter((_, i) => i < 8 * 4 || i >= 9 * 4) },
    },
  })
  expect(removed.ok()).toBe(true)
  await page.goto('/')
  await expect(card).toBeVisible()
  await expect(card).not.toContainText('Continue at')
  await page.goto(`/pages/${lecture.id}`)
  await page.waitForTimeout(500)
  await expect(page.getByRole('region', { name: /^Continue at/ })).toHaveCount(0)
})
