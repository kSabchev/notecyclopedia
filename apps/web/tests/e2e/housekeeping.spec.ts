import type { Page } from '@playwright/test'
import { expect, screenReady, test } from './fixtures'

async function signUp(page: Page, name: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`${name.toLowerCase()}-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  await screenReady(page, '/')
}
const widgets = (page: Page) => page.locator('.ProseMirror [data-type="widget"]')

test('a copied block keeps what it shows, in the editor and after saving', async ({ page }) => {
  await signUp(page, 'Copier')
  const course = await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()
  const spec = {
    version: 1,
    name: 'Circular speed',
    inputs: [{ key: 'r', label: 'Orbit radius', unit: 'km', default: 7000 }],
    outputs: [{ key: 'v', label: 'Orbital speed', unit: 'km/s', expr: 'sqrt(398600 / r)' }],
  }
  const blocks = [
    { kind: 'plot', spec, sourceCalculatorId: null, plot: { x: 'r', y: ['v'], from: 6600, to: 42000 } },
    { kind: 'transfer', body: 'mars', r1: 3800, r2: 20400 },
  ]
  const line = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] })
  const created = await page.request.post('/api/pages', {
    data: {
      courseId: course.id,
      title: 'Copied blocks',
      type: 'lecture',
      content: {
        type: 'doc',
        content: [line('Above'), ...blocks.map((attrs) => ({ type: 'widget', attrs })), line('Below')],
      },
    },
  })
  const { id } = await created.json()
  await page.goto(`/pages/${id}/edit`)
  await expect(widgets(page)).toHaveCount(2)
  await page.locator('.ProseMirror').focus()
  await page.keyboard.press('ControlOrMeta+a')
  // The browser's own clipboard events, with a clipboard of the test's: the system one is not always there.
  const html = await page.locator('.ProseMirror').evaluate((el) => {
    const clipboardData = new DataTransfer()
    el.dispatchEvent(new ClipboardEvent('copy', { clipboardData, bubbles: true, cancelable: true }))
    return clipboardData.getData('text/html')
  })
  expect(html).toContain('data-widget')
  // Opened again, nothing is selected: text typed while everything still counts as selected would replace it all.
  await page.goto(`/pages/${id}/edit`)
  await expect(widgets(page)).toHaveCount(2)
  // Typing at the end settles the cursor there, so the paste cannot replace a block.
  await page.getByText('Below', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' them')
  await expect(page.getByText('Below them', { exact: true })).toBeVisible()
  await page.locator('.ProseMirror').evaluate((el, copied) => {
    const clipboardData = new DataTransfer()
    clipboardData.setData('text/html', copied)
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }))
  }, html)
  await expect(widgets(page)).toHaveCount(4)
  await expect(page.getByText(/cannot be shown/)).toHaveCount(0)
  await page.getByRole('button', { name: 'Save revision' }).click()
  await screenReady(page, '/pages/$pageId')
  // Stored as before: each block's own fields, and only those.
  const saved = (await (await page.request.get(`/api/pages/${id}`)).json()) as {
    content: { content: { type: string; attrs: { kind: string } }[] }
  }
  const stored = saved.content.content.filter((n) => n.type === 'widget').map((n) => n.attrs)
  expect(stored.filter((a) => a.kind === 'plot').length).toBe(2)
  for (const attrs of stored) expect(attrs).toEqual(blocks.find((b) => b.kind === attrs.kind))
})

test('screens are counted without ids and sent when the tab is hidden', async ({ page }) => {
  await signUp(page, 'Counter')
  const sent: Record<string, number>[] = []
  await page.route('**/api/reports/screens', async (route) => {
    sent.push(route.request().postDataJSON().screens)
    await route.fulfill({ status: 204 })
  })
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: 'Lectures' }).click()
  await screenReady(page, '/lectures')
  await nav.getByRole('link', { name: 'Formulas' }).click()
  await screenReady(page, '/formulas')
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await expect.poll(() => sent.length).toBe(1)
  expect(sent[0]).toMatchObject({ '/lectures': 1, '/formulas': 1 })
})

test('an error in the app is reported once, without the text it quotes', async ({ page }) => {
  await signUp(page, 'Unlucky')
  const reports: { name: string; message: string; screen?: string }[] = []
  await page.route('**/api/reports/errors', async (route) => {
    reports.push(route.request().postDataJSON())
    await route.fulfill({ status: 204 })
  })
  await page.evaluate(() => {
    for (let i = 0; i < 3; i++) Promise.reject(new TypeError('Cannot read "my private note" here'))
  })
  await expect.poll(() => reports.length).toBe(1)
  expect(reports[0]).toMatchObject({ name: 'TypeError', message: 'Cannot read "…" here', screen: '/' })
})

test('admins see what is used, by feature and screen', async ({ page }, testInfo) => {
  await page.route('**/api/admin/access', (route) => route.fulfill({ json: { isAdmin: true } }))
  await page.route('**/api/admin/claude-calls*', (route) =>
    route.fulfill({ json: { calls: [], hasMore: false } }),
  )
  const days: string[] = []
  let features = [
    { feature: 'practice-problem', count: 1240, days: 12, lastDay: '2026-12-24' },
    { feature: 'mock-exam', count: 3, days: 2, lastDay: '2026-12-20' },
    { feature: '/lectures', count: 80, days: 12, lastDay: '2026-12-24' },
    { feature: '/pages/$pageId', count: 410, days: 14, lastDay: '2026-12-24' },
  ]
  await page.route('**/api/admin/feature-usage*', (route) => {
    days.push(new URL(route.request().url()).searchParams.get('days') ?? '')
    return route.fulfill({ json: { counting: true, features } })
  })
  await signUp(page, 'Admin')
  await page.getByRole('link', { name: 'Usage', exact: true }).click()
  await screenReady(page, '/admin/claude-usage')
  await expect(page.getByRole('row', { name: /Practice problem checked 1,240 Dec 24, 2026/ })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Screens' }).getByText('/pages/$pageId')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('usage.png'), fullPage: true })
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.screenshot({ path: testInfo.outputPath('usage-360.png'), fullPage: true })
  features = []
  await page.getByLabel('Last').selectOption('7')
  await expect(page.getByText('Nothing has been counted in this period yet.')).toBeVisible()
  expect(days.at(-1)).toBe('7')
})
