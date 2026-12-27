import type { Locator, Page } from '@playwright/test'
import { expect, screenReady, test } from './fixtures'

const text = (t: string) => ({ type: 'text', text: t })
const filler = 'Two point masses attract each other along the line between them. '.repeat(14)
const sections = (n: number) =>
  Array.from({ length: n }, (_, i) => [
    { type: 'heading', attrs: { level: 2 }, content: [text(`${i + 1}. Section`)] },
    { type: 'paragraph', content: [text(filler)] },
    { type: 'paragraph', content: [text(filler)] },
  ]).flat()

/** The element's top is below everything sticky at the top of the screen (header, the lecture's tools). */
const clearOfBars = (target: Locator) =>
  target.evaluate((t) => {
    const top = t.getBoundingClientRect().top
    const bars = [...document.querySelectorAll('header, nav')].filter(
      (e) =>
        getComputedStyle(e).position === 'sticky' && e.getBoundingClientRect().top < 200 && !e.contains(t),
    )
    return bars.every(
      (b) => b.getBoundingClientRect().bottom <= top + 1 || b.getBoundingClientRect().width < 300,
    )
  })

/** To the end of the lecture's text (on a phone, Connected and the rest follow it, with their own links). */
async function scrollToEnd(page: Page) {
  await page
    .getByText(filler.trim())
    .last()
    .evaluate((p) => p.scrollIntoView({ block: 'end' }))
}

// No AI: the lecture's original, Practise and calculators stay at the top while reading.
test('a lecture page keeps its original, Practise and calculators in reach while reading', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Reader')
  await page.getByLabel('Email').fill(`tools-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const { id: courseId } = await post<{ id: string }>('/api/courses', { name: 'Orbital mechanics' })
  const page_ = (title: string, lectureNumber: number | null) =>
    post<{ id: string; content: { content: { attrs?: { id?: string } }[] } }>('/api/pages', {
      courseId,
      title,
      type: lectureNumber === null ? 'note' : 'lecture',
      lectureNumber,
      content: { type: 'doc', content: sections(12) },
    })
  const lecture = await page_('The two-body problem', 1)
  const bare = await page_('Lecture without extras', 2)
  const note = await page_('A note outside the lectures', null)
  await page.request.post('/api/files', {
    params: { courseId },
    multipart: {
      lectureNumber: '1',
      files: {
        name: 'lecture-01.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('The two-body problem: slides'),
      },
    },
  })
  const calc = await post<{ id: string }>('/api/calculators', {
    courseId,
    lectureNumber: 1,
    spec: {
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600.4418 },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
    },
  })

  // At the end of a long lecture the original, Practise and the calculator are still on screen.
  await page.goto(`/pages/${lecture.id}`)
  const tools = page.getByRole('navigation', { name: 'This lecture: original, calculators and practice' })
  await expect(tools).toBeVisible()
  await scrollToEnd(page)
  const original = tools.getByRole('link', { name: /^Original/ })
  await expect(original).toBeInViewport()
  await expect(original).toHaveAttribute('target', '_blank')
  await expect(original).toHaveAttribute('title', 'lecture-01.txt')
  await expect(tools.getByRole('link', { name: 'Practise' })).toBeInViewport()

  // The calculator, and Back to the same place in the lecture.
  const y = await page.evaluate(() => window.scrollY)
  await tools.getByRole('link', { name: 'Circular speed' }).click()
  await expect(page).toHaveURL(`/calculators/${calc.id}`)
  await page.goBack()
  await screenReady(page, '/pages/$pageId')
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(y - 50)

  // Practise opens that lecture's practice.
  await tools.getByRole('link', { name: 'Practise' }).click()
  await expect(page).toHaveURL(new RegExp(`/practise\\?courseId=${courseId}&lecture=1$`))
  await expect(page.getByRole('button', { name: 'Practice problem: Circular speed' })).toBeVisible()

  // A heading reached through a link is not hidden under the tools.
  const fifth = lecture.content.content.filter((n) => n.attrs?.id)[4]?.attrs?.id
  await page.goto(`/pages/${lecture.id}#${fifth}`)
  const heading = page.getByRole('heading', { name: '5. Section' })
  await expect(heading).toBeInViewport()
  expect(await clearOfBars(heading)).toBe(true)

  // A lecture with neither original nor calculator still offers Practise; a page outside lectures shows nothing.
  await page.goto(`/pages/${bare.id}`)
  await expect(tools.getByRole('link')).toHaveText(['Practise'])
  await page.goto(`/pages/${note.id}`)
  await expect(page.getByRole('heading', { name: 'A note outside the lectures' })).toBeVisible()
  await expect(tools).toHaveCount(0)

  // At phone width, in Bulgarian, the tools sit under the header without pushing the page sideways, and a heading
  // reached through a link is clear of both.
  await page.setViewportSize({ width: 360, height: 800 })
  await page.evaluate(() => localStorage.setItem('nc.lang', 'bg'))
  await page.goto(`/pages/${lecture.id}`)
  const bgTools = page.getByRole('navigation', { name: 'Тази лекция: оригинал, калкулатори и упражнения' })
  await scrollToEnd(page)
  await expect(bgTools.getByRole('link', { name: /^Оригинал/ })).toBeInViewport({ ratio: 1 })
  await expect(bgTools.getByRole('link', { name: 'Упражнявай' })).toBeInViewport({ ratio: 1 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.goto(`/pages/${lecture.id}#${fifth}`)
  await expect(page.getByRole('heading', { name: '5. Section' })).toBeInViewport()
  expect(await clearOfBars(page.getByRole('heading', { name: '5. Section' }))).toBe(true)
})
