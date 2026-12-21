import { expect, test } from '@playwright/test'

// No AI anywhere: past exams are tagged by hand and counted.
test('past exams: added with problems tagged by lecture, counted in Exam prep, a calculator linked to a problem', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Exam archivist')
  await page.getByLabel('Email').fill(`past-exams-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const courseId = (
    (await (await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })).json()) as {
      id: string
    }
  ).id
  const createPage = (data: Record<string, unknown>) =>
    page.request.post('/api/pages', { data: { courseId, ...data } })
  await createPage({ title: 'Kepler orbits', type: 'lecture', lectureNumber: 3 })
  await createPage({ title: 'Orbital transfers', type: 'lecture', lectureNumber: 4 })
  await createPage({ title: 'Hohmann example', type: 'seminar', lectureNumber: 4 })
  await page.request.post('/api/files', {
    params: { courseId },
    multipart: {
      files: {
        name: 'final-2025.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('1. Transfer time. 2. Period.'),
      },
    },
  })
  await page.request.post('/api/calculators', {
    data: {
      courseId,
      spec: {
        version: 1,
        name: 'Transfer time',
        inputs: [{ key: 'a', label: 'Semi-major axis', unit: 'km', default: 10000 }],
        constants: { mu: 398600.4418 },
        outputs: [{ key: 't', label: 'Time', unit: 's', expr: 'pi * sqrt(a^3 / mu)' }],
      },
    },
  })

  // Exam prep says what past exams are for, and adds one.
  await page.goto('/study')
  const section = page.getByRole('region', { name: 'Past exams · Astrodynamics' })
  await expect(section.getByText(/No past exams yet/)).toBeVisible()
  await section.getByRole('link', { name: 'Add a past exam' }).click()

  const form = page.getByRole('form', { name: 'New past exam' })
  await form.getByLabel('Title').fill('Final, June 2025')
  await form.getByLabel('Date (optional)').fill('2025-06-20')
  await form.getByLabel('Upload (optional)').selectOption({ label: 'final-2025.txt' })
  for (let i = 0; i < 3; i++) await form.getByRole('button', { name: 'Add a problem' }).click()
  const problem = (n: string) => form.getByRole('group', { name: `Problem ${n}` })
  await problem('1').getByLabel('Lecture').selectOption({ label: 'Lecture 4 · Orbital transfers' })
  await problem('1').getByLabel('Example problem (optional)').selectOption({ label: 'Hohmann example' })
  await problem('2').getByLabel('Number').fill('2a')
  await problem('2a').getByLabel('Lecture').selectOption({ label: 'Lecture 4 · Orbital transfers' })
  await problem('3').getByLabel('Lecture').selectOption({ label: 'Lecture 3 · Kepler orbits' })
  await form.getByRole('button', { name: 'Save' }).click()

  // The exam: its problems with their lectures and example problem; my own calculator linked to one.
  await expect(page.getByRole('heading', { name: 'Final, June 2025', level: 1 })).toBeVisible()
  await expect(page.getByText('June 20, 2025 · 3 problems')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Open the exam' })).toHaveAttribute(
    'href',
    /\/api\/files\/.+inline=1/,
  )
  const first = page.getByRole('listitem', { name: 'Problem 1' })
  await expect(first).toContainText('Lecture 4 · Orbital transfers')
  await expect(first.getByRole('link', { name: 'Hohmann example' })).toBeVisible()
  await first.getByLabel('My calculator for problem 1').selectOption({ label: 'Transfer time' })
  await expect(first.getByRole('link', { name: 'Calculator' })).toBeVisible()

  // At phone width it still fits.
  await page.setViewportSize({ width: 360, height: 800 })
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  await page.setViewportSize({ width: 1280, height: 800 })

  // Edited: a problem removed, its order kept for the rest.
  await page.getByRole('button', { name: 'Edit past exam' }).click()
  await page.getByRole('button', { name: 'Remove problem 3' }).click()
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('June 20, 2025 · 2 problems')).toBeVisible()
  await expect(
    page.getByRole('listitem', { name: 'Problem 1' }).getByRole('link', { name: 'Calculator' }),
  ).toBeVisible()

  // Back in Exam prep: which lectures it drew on, most first.
  await page.getByRole('link', { name: '← Exam prep' }).click()
  const drewOn = section.getByRole('group', { name: 'What past exams drew on' })
  await expect(drewOn.getByRole('listitem')).toHaveCount(1)
  await expect(drewOn.getByRole('listitem', { name: 'Lecture 4 · Orbital transfers' })).toContainText(
    '2 problems · in 1 of 1 exams',
  )
  await expect(section.getByRole('link', { name: 'Final, June 2025' })).toBeVisible()

  // Deleted after asking.
  await section.getByRole('link', { name: 'Final, June 2025' }).click()
  await page.getByRole('button', { name: 'Edit past exam' }).click()
  await page.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()
  await expect(page).toHaveURL('/study')
  await expect(section.getByText(/No past exams yet/)).toBeVisible()
})
