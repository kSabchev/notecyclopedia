import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

async function register(page: Page) {
  const email = `offline-${crypto.randomUUID()}@example.test`
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Offline user')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  return email
}

async function createCourse(page: Page) {
  return (
    (await (await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })).json()) as {
      id: string
    }
  ).id
}
function connection(page: Page) {
  // The browser goes offline. (Simulated in the page: cutting the network would also cut the dev server's live
  // reload, which reloads the page; production has no such client.)
  return (online: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
      window.dispatchEvent(new Event(value ? 'online' : 'offline'))
    }, online)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/login')
})

test('offline reading keeps five recent pages only until reconnect', async ({ page }) => {
  await register(page)
  const courseId = await createCourse(page)
  const setOnline = connection(page)

  let next = ''
  for (let i = 6; i >= 1; i--) {
    const response = await page.request.post('/api/pages', {
      data: {
        courseId,
        type: 'lecture',
        lectureNumber: i,
        title: `Lesson ${i}`,
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [
                { type: 'mathInline', attrs: { latex: 'x^2' } },
                ...(next
                  ? [
                      {
                        type: 'text',
                        text: 'Read next',
                        marks: [{ type: 'link', attrs: { href: `/pages/${next}` } }],
                      },
                    ]
                  : []),
              ],
            },
          ],
        },
      },
    })
    expect(response.ok()).toBeTruthy()
    next = (await response.json()).id
  }
  await page.goto(`/pages/${next}`)
  for (let i = 1; i <= 6; i++) {
    await expect(page.getByRole('heading', { name: `Lesson ${i}`, exact: true }).first()).toBeVisible()
    if (i < 6) await page.getByRole('link', { name: 'Read next' }).click()
  }
  await page.setViewportSize({ width: 360, height: 800 })
  await setOnline(false)
  const read = page.getByRole('button', { name: 'Read offline' })
  await read.click()
  const dialog = page.getByRole('dialog', { name: 'Read offline' })
  await expect(dialog.getByRole('heading', { name: 'Lesson 6' })).toBeVisible()
  await expect(dialog.getByRole('option')).toHaveText([
    'Lesson 6',
    'Lesson 5',
    'Lesson 4',
    'Lesson 3',
    'Lesson 2',
  ])
  await dialog.getByLabel('Recently opened').selectOption({ label: 'Lesson 2' })
  await expect(dialog.locator('.katex').first()).toBeVisible()
  await expect(dialog.getByRole('link')).toHaveCount(0)
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.screenshot({ animations: 'disabled', path: test.info().outputPath('offline-phone.png') })
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await page.setViewportSize({ width: 1280, height: 850 })
  await read.click()
  await expect(dialog).toBeVisible()
  await page.screenshot({ animations: 'disabled', path: test.info().outputPath('offline-desktop.png') })
  await page.route('**/api/pages/*', (route) =>
    route.fulfill({ status: 404, json: { error: 'No longer available' } }),
  )
  await setOnline(true)
  await expect(dialog).toBeHidden()
  await expect(page.getByText('No longer available', { exact: false }).first()).toBeVisible()
  await setOnline(false)
  await expect(page.getByRole('status').filter({ hasText: 'You are offline' })).toBeVisible()
  await expect(read).toHaveCount(0)
})

async function createLesson(owner: Page, courseId: string) {
  const result = await owner.request.post('/api/pages', {
    data: {
      courseId,
      type: 'lecture',
      lectureNumber: 1,
      title: 'Orbital velocity',
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Circular orbit example' }] }],
      },
    },
  })
  expect(result.ok()).toBeTruthy()
  return `/pages/${(await result.json()).id}`
}

async function saveCopy(page: Page, path: string) {
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/offline.js')
    await navigator.serviceWorker.ready
  })
  await page.goto(path)
  await expect(page.getByText('Circular orbit example', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Save offline' }).click()
  await expect(page.getByText(/Anyone using this browser/)).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
  await page.getByRole('dialog').getByRole('button', { name: 'Save offline' }).click()
  await expect(page.getByRole('button', { name: /Remove offline copy/ })).toBeVisible()
}

test('trusted device reopens a saved lesson once the tab closes and expires it after 24 hours', async ({
  page,
  context,
}) => {
  await register(page)
  await saveCopy(page, await createLesson(page, await createCourse(page)))
  const saved = await page.evaluate(() => Date.now())
  await page.close()
  const reader = await context.newPage()
  await reader.setViewportSize({ width: 360, height: 800 })
  await context.setOffline(true)
  await reader.goto('/')
  await expect(reader.getByText('Circular orbit example')).toBeVisible()
  await reader.screenshot({ path: test.info().outputPath('trusted-reader.png') })
  await reader.clock.setFixedTime(new Date(saved + 86400000))
  await reader.reload()
  await expect(reader.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible()
  await expect(reader.getByText('Circular orbit example')).toHaveCount(0)
  expect(await reader.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
})

test('removing the trusted copy clears it in other offline windows', async ({ page, context }) => {
  await register(page)
  await saveCopy(page, await createLesson(page, await createCourse(page)))
  await page.close()
  await context.setOffline(true)
  const first = await context.newPage()
  const second = await context.newPage()
  await first.goto('/')
  await second.goto('/')
  await expect(second.getByText('Circular orbit example')).toBeVisible()
  await first.getByRole('button', { name: 'Remove offline copy' }).click()
  await expect(first.getByRole('article')).toBeHidden()
  await expect(second.getByRole('article')).toBeHidden()
  expect(await second.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
})

test('a full device reports failure without claiming that the lesson was saved', async ({ page }) => {
  await register(page)
  const path = await createLesson(page, await createCourse(page))
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/offline.js')
    await navigator.serviceWorker.ready
  })
  await page.goto(path)
  await page.evaluate(() => {
    const write = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (key === 'nc.offlineLesson.v1') throw new DOMException('Full', 'QuotaExceededError')
      write.call(this, key, value)
    }
  })
  await page.getByRole('button', { name: 'Save offline' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Save offline' }).click()
  await expect(page.getByText(/Could not save this page/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Save offline' })).toBeEnabled()
  expect(await page.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
})

async function openOffline(page: Page, path: string) {
  await saveCopy(page, path)
  await page.route('**/api/**', (route) => route.abort('internetdisconnected'))
  await connection(page)(false)
  await page.getByRole('button', { name: 'Read offline' }).click()
  await expect(page.getByRole('dialog').getByText('Circular orbit example')).toBeVisible()
}

test('a removed viewer loses the lesson on reconnect', async ({ page, browser }) => {
  const email = await register(page)
  const owner = await browser.newPage()
  try {
    await owner.goto('/login')
    await register(owner)
    const courseId = await createCourse(owner)
    const members = `/api/courses/${courseId}/members`
    const added = await owner.request.post(members, { data: { email, role: 'viewer' } })
    expect(added.status()).toBe(201)
    const path = await createLesson(owner, courseId)
    await openOffline(page, path)
    expect((await owner.request.delete(`${members}/${(await added.json()).userId}`)).ok()).toBeTruthy()
    await page.unroute('**/api/**')
    const denied = page.waitForResponse(
      (r) => new URL(r.url()).pathname === `/api${path}` && [403, 404].includes(r.status()),
    )
    await connection(page)(true)
    await denied
    await expect(page.getByText('Circular orbit example')).toHaveCount(0)
    await expect.poll(() => page.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
    await connection(page)(false)
    await expect(page.getByText(/You are offline/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Read offline' })).toHaveCount(0)
  } finally {
    await owner.close()
  }
})

test('signing out and changing accounts leaves no previous reading list', async ({ page }) => {
  await register(page)
  const path = await createLesson(page, await createCourse(page))
  await openOffline(page, path)
  await page.keyboard.press('Escape')
  await page.unroute('**/api/**')
  // Keep the offline event in effect so reconnect cannot clear the list for us.
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL('/login')
  expect(await page.evaluate(() => localStorage.getItem('nc.offlineLesson.v1'))).toBeNull()
  await expect(page.getByRole('button', { name: 'Read offline' })).toHaveCount(0)
  await register(page)
  await connection(page)(false)
  await expect(page.getByText(/You are offline/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Read offline' })).toHaveCount(0)
  await expect(page.getByText('Astrodynamics')).toHaveCount(0)
})
