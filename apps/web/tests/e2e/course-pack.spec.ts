import { readFile } from 'node:fs/promises'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

async function signUp(page: Page, name: string) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(`pack-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
}

// No AI: a professor downloads a course pack, and a student imports it as their own course.
test('a course pack goes from a professor to a student as the student’s own copy', async ({ browser }) => {
  const professor = await (await browser.newContext()).newPage()
  await signUp(professor, 'Professor')
  const courseId = (
    (await (
      await professor.request.post('/api/courses', { data: { name: 'Orbital mechanics' } })
    ).json()) as {
      id: string
    }
  ).id
  await professor.request.post('/api/pages', {
    data: {
      courseId,
      title: 'Kepler orbits',
      type: 'lecture',
      lectureNumber: 1,
      content: { type: 'doc', content: [] },
    },
  })
  await professor.request.post('/api/files', {
    params: { courseId },
    multipart: {
      lectureNumber: '1',
      files: { name: 'lecture-1.txt', mimeType: 'text/plain', buffer: Buffer.from('Kepler slides') },
    },
  })

  await professor.goto(`/courses/${courseId}`)
  const card = professor.getByRole('heading', { name: 'Course pack' }).locator('..')
  await expect(card.getByText(/No members, history, plans/)).toBeVisible()
  await card.getByLabel('Also the uploads its articles were drafted from').check()
  await expect(card.getByRole('link', { name: 'Download course pack' })).toHaveAttribute(
    'href',
    `/api/backup/pack/${courseId}?sources=1`,
  )
  await card.getByLabel('Also the uploads its articles were drafted from').uncheck()
  const downloading = professor.waitForEvent('download')
  await card.getByRole('link', { name: 'Download course pack' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('Orbital-mechanics-course-pack.zip')
  const zip = await readFile((await download.path()) as string)

  // The student imports it from the Backup page, after a preview that says what it is.
  const student = await (await browser.newContext()).newPage()
  await signUp(student, 'Student')
  await student.goto('/backup')
  await student
    .getByLabel('Backup ZIP file')
    .setInputFiles({ name: 'pack.zip', mimeType: 'application/zip', buffer: zip })
  await student.getByRole('button', { name: 'Preview backup' }).click()
  await expect(student.getByRole('heading', { name: 'Course pack: Orbital mechanics' })).toBeVisible()
  await expect(student.getByText('Pages: 1')).toBeVisible()
  await student.getByRole('button', { name: 'Create copies' }).click()
  await student.getByRole('dialog').getByRole('button', { name: 'Create copies' }).click()
  await expect(student.getByRole('heading', { name: 'Backup imported as new copies.' })).toBeVisible()

  await student.goto('/')
  await expect(student.getByRole('navigation', { name: 'Main' }).getByText('Orbital mechanics')).toBeVisible()
})
