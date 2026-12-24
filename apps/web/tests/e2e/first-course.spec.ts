import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

async function signup(page: Page) {
  const email = `first-${crypto.randomUUID()}@example.test`
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Student')
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  return email
}

async function createCourse(page: Page) {
  const main = page.getByRole('main')
  await main.getByLabel('Course name').fill('Mechanics')
  await main.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(main.getByLabel('Course name')).toHaveCount(0)
}

test('first upload waits for an editable course', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await signup(page)
  await page.getByRole('link', { name: 'Upload files', exact: true }).first().click()
  await expect(page.getByRole('main').getByLabel('Course name')).toBeVisible()
  await expect(page.locator('input[type=file]')).toHaveCount(0)
  await createCourse(page)
  await expect(page.getByLabel('Upload to course').locator('option:checked')).toHaveText('Mechanics')
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'motion.md', mimeType: 'text/markdown', buffer: Buffer.from('Motion') })
  await expect(page.getByRole('row').filter({ hasText: 'motion.md' })).toBeVisible()
  const receipt = page.getByRole('status').filter({ hasText: 'Uploaded motion.md' })
  await expect(receipt).toBeInViewport({ ratio: 1 })
  await page.screenshot({ path: test.info().outputPath('upload-receipt.png') })
  await page.route('**/api/files?*', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ status: 400, json: { error: 'Upload rejected' } })
      : route.continue(),
  )
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'second.md', mimeType: 'text/markdown', buffer: Buffer.from('Second') })
  await expect(page.getByRole('alert').filter({ hasText: 'Upload rejected' })).toBeVisible()
  await expect(receipt).toHaveCount(0)
})

test('a lecture can retry a temporary failure at the linked section but not denied access', async ({
  page,
}) => {
  await signup(page)
  const course = await (await page.request.post('/api/courses', { data: { name: 'Mechanics' } })).json()
  const lesson = await (
    await page.request.post('/api/pages', {
      data: {
        courseId: course.id,
        title: 'Motion',
        type: 'lecture',
        lectureNumber: 1,
        content: {
          type: 'doc',
          content: [
            ...Array.from({ length: 30 }, () => ({
              type: 'paragraph',
              content: [{ type: 'text', text: 'Background' }],
            })),
            { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Acceleration' }] },
          ],
        },
      },
    })
  ).json()
  const url = `/pages/${lesson.id}#${lesson.content.content[30].attrs.id}`
  const api = `**/api/pages/${lesson.id}`
  await page.setViewportSize({ width: 360, height: 800 })
  await page.route(api, (r) => r.fulfill({ status: 503, json: { error: 'Lecture temporarily unavailable' } }))
  await page.goto(url)
  await expect(page.getByRole('alert').filter({ hasText: 'Lecture temporarily unavailable' })).toBeVisible()
  const retry = page.getByRole('button', { name: 'Retry', exact: true })
  await expect(retry).toBeInViewport()
  await page.screenshot({ path: test.info().outputPath('lecture-retry.png') })
  await page.unroute(api)
  await retry.click()
  const heading = page.getByRole('heading', { name: 'Acceleration' })
  await expect(heading).toBeInViewport()
  await expect(page).toHaveURL(url)
  await page.route(api, (r) => r.fulfill({ status: 403, json: { error: 'Access denied' } }))
  await page.reload()
  await expect(page.getByRole('alert').filter({ hasText: 'Access denied' })).toBeVisible()
  await expect(retry).toHaveCount(0)
  await expect(heading).toHaveCount(0)
})

test('Home keeps the course name after a failed request and allows retry', async ({ page }) => {
  await signup(page)
  const main = page.getByRole('main')
  await main.getByRole('button', { name: 'Create a course', exact: true }).click()
  await page.route(
    '**/api/courses',
    (route) => route.fulfill({ status: 400, json: { error: 'Try another name' } }),
    { times: 1 },
  )
  const name = main.getByLabel('Course name')
  await name.fill('Mechanics')
  await main.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(main.getByRole('alert')).toContainText('Try another name')
  await expect(name).toHaveValue('Mechanics')
  await createCourse(page)
  await page.goto('/pages/new')
  await expect(page.locator('#course option:checked')).toHaveText('Mechanics')
  await expect(page.getByRole('button', { name: 'Save revision' })).toBeEnabled()
})

test('viewer can create a personal course without losing a draft', async ({ page, browser }) => {
  const email = await signup(page)
  const teacher = await browser.newPage()
  await signup(teacher)
  const { id } = await (await teacher.request.post('/api/courses', { data: { name: 'Shared' } })).json()
  expect(
    (await teacher.request.post(`/api/courses/${id}/members`, { data: { email, role: 'viewer' } })).ok(),
  ).toBeTruthy()
  await teacher.close()
  await page.goto('/pages/new')
  await page.locator('#page-title').fill('Momentum')
  await page.getByLabel('Page content').fill('Conservation of momentum')
  await expect(page.getByRole('button', { name: 'Save revision' })).toBeDisabled()
  await createCourse(page)
  await expect(page.locator('#page-title')).toHaveValue('Momentum')
  await page.getByRole('button', { name: 'Save revision' }).click()
  await expect(page.getByRole('heading', { name: 'Momentum', exact: true })).toBeVisible()
  await expect(page.getByText('Conservation of momentum', { exact: true })).toBeVisible()
})
