import { expect, test } from './fixtures'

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
  const section = page.getByRole('region', { name: 'Past exams' })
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
  await expect(page.getByText('Astrodynamics · June 20, 2025 · 3 problems')).toBeVisible()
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
  await expect(page.getByText('Astrodynamics · June 20, 2025 · 2 problems')).toBeVisible()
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

test('the text of a past exam problem is saved, shown with its answer, and asked in a mock exam', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Exam writer')
  await page.getByLabel('Email').fill(`past-text-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()
  await page.request.post('/api/pages', {
    data: { courseId: course.id, title: 'Kepler', type: 'lecture', lectureNumber: 3 },
  })
  await page.request.post('/api/files', {
    params: { courseId: course.id },
    multipart: { files: { name: 'june.txt', mimeType: 'text/plain', buffer: Buffer.from('1. Period.') } },
  })

  await page.goto(`/study/exams/new?courseId=${course.id}`)
  const form = page.getByRole('form', { name: 'New past exam' })
  await form.getByLabel('Title').fill('June 2025')
  await form.getByLabel('Upload (optional)').selectOption({ label: 'june.txt' })
  await expect(form.getByRole('link', { name: 'Open the upload to copy from it' })).toBeVisible()
  await form.getByRole('button', { name: 'Add a problem' }).click()
  await form.getByLabel('Lecture').selectOption({ label: 'Lecture 3 · Kepler' })
  await form.getByLabel('Text of the problem (optional)').fill('Find the period for $a = 7000$ km.')
  await form.getByLabel('Its answer or solution (optional)').fill('About **97 minutes**.')
  await page.screenshot({ path: testInfo.outputPath('form.png'), fullPage: true })
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth)
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await fits()).toBeLessThanOrEqual(360)
  await page.screenshot({ path: testInfo.outputPath('form-360.png'), fullPage: true })
  await form.getByRole('button', { name: 'Save' }).click()

  const problem = page.getByRole('listitem', { name: 'Problem 1' })
  await expect(problem.locator('.katex').first()).toBeVisible()
  await expect(problem.getByText('97 minutes')).toBeHidden()
  await problem.getByText('Show the answer').click()
  await expect(problem.getByText('97 minutes')).toBeVisible()
  expect(await fits()).toBeLessThanOrEqual(360)
  await page.screenshot({ path: testInfo.outputPath('exam-360.png'), fullPage: true })
  await page.setViewportSize({ width: 1280, height: 800 })

  await page.goto(`/study/mock?courseId=${course.id}`)
  await expect(page.getByText('1 past exam question')).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('mock.png'), fullPage: true })
  await page.getByRole('button', { name: 'Start the clock' }).click()
  await expect(page.getByText('· June 2025, 1')).toBeVisible()
  await expect(page.getByText('Find the period for')).toBeVisible()
  await expect(page.getByText('97 minutes')).toHaveCount(0)
})

test('Exam prep shows the past exams of every course, whichever one a plan is for', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Two courses')
  await page.getByLabel('Email').fill(`past-all-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const make = async (path: string, data: object) =>
    (await (await page.request.post(`/api${path}`, { data })).json()) as { id: string }
  const orbits = await make('/courses', { name: 'Astrodynamics' })
  const maths = await make('/courses', { name: 'Mathematical analysis of functions of several variables' })
  await make('/courses', { name: 'No exams yet' })
  await make('/pages', { courseId: orbits.id, title: 'Kepler orbits', type: 'lecture', lectureNumber: 1 })
  await make('/pages', { courseId: maths.id, title: 'Gradients', type: 'lecture', lectureNumber: 1 })
  await make('/past-exams', {
    courseId: orbits.id,
    title: 'Final 2025',
    problems: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ label: `${n}`, lectureNumber: n, question: 'Find it.' })),
  })
  await make('/past-exams', {
    courseId: maths.id,
    title: 'January exam',
    takenOn: '2026-01-20',
    problems: [
      { label: '1', lectureNumber: 1 },
      { label: '2', lectureNumber: null },
    ],
  })

  await page.goto('/study')
  const section = page.getByRole('region', { name: 'Past exams' })
  const course = (name: string | RegExp) =>
    section.locator('details').filter({ has: page.getByRole('heading', { name, level: 3 }) })
  await expect(section.getByRole('heading', { level: 3 })).toHaveCount(2)
  await expect(course('Astrodynamics').getByText('7 problems · 7 can be asked in a mock exam')).toBeVisible()
  await expect(
    course('Astrodynamics').getByRole('listitem', { name: 'Lecture 1 · Kepler orbits' }),
  ).toBeVisible()
  await expect(course('Astrodynamics').getByRole('listitem', { name: 'Lecture 7' })).toBeHidden()
  await course('Astrodynamics').getByText('2 more lectures').click()
  await expect(course('Astrodynamics').getByRole('listitem', { name: 'Lecture 7' })).toBeVisible()
  await expect(course(/^Mathematical/).getByRole('listitem', { name: 'Lecture 1 · Gradients' })).toBeVisible()
  await expect(course(/^Mathematical/).getByText('1 problem not tagged with a lecture')).toBeVisible()
  // The plan form's course changes nothing here.
  await page.getByRole('form').getByLabel('Course').selectOption({ label: 'No exams yet' })
  await expect(section.getByRole('heading', { level: 3 })).toHaveCount(2)
  await page.screenshot({ path: testInfo.outputPath('all.png'), fullPage: true })
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await section.screenshot({ path: testInfo.outputPath('all-360.png') })
  await page.setViewportSize({ width: 1280, height: 800 })

  // From the section, the form asks for the course; changing it keeps what was typed.
  await section.getByRole('link', { name: 'Add a past exam', exact: true }).click()
  const form = page.getByRole('form', { name: 'New past exam' })
  await form.getByLabel('Title').fill('Retake')
  await form.getByRole('button', { name: 'Add a problem' }).click()
  await form.getByLabel('Text of the problem (optional)').fill('Find the gradient.')
  await form.getByLabel('Course').selectOption({ label: 'No exams yet' })
  await expect(form.getByLabel('Lecture').getByRole('option')).toHaveCount(1)
  await form
    .getByLabel('Course')
    .selectOption({ label: 'Mathematical analysis of functions of several variables' })
  await form.getByLabel('Lecture').selectOption({ label: 'Lecture 1 · Gradients' })
  await expect(form.getByLabel('Title')).toHaveValue('Retake')
  await expect(form.getByLabel('Text of the problem (optional)')).toHaveValue('Find the gradient.')
  await form.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('heading', { name: 'Retake', level: 1 })).toBeVisible()
  await page.getByRole('link', { name: '← Exam prep' }).click()
  await expect(course(/^Mathematical/).getByRole('link', { name: 'Retake' })).toBeVisible()

  // From a course, the form is already for it.
  await section.getByRole('link', { name: 'Add a past exam to Mathematical' }).click()
  await expect(form.getByLabel('Course')).toHaveValue(maths.id)
})

test('past exams that cannot be loaded say so', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Unlucky')
  await page.getByLabel('Email').fill(`past-error-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  // Without a course there is nothing to add an exam to, so there is no section.
  await page.goto('/study')
  await expect(page.getByRole('heading', { name: 'My plans' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Past exams' })).toHaveCount(0)

  await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })
  await page.route('**/api/past-exams/overview', (route) =>
    route.fulfill({ status: 500, json: { error: 'Something went wrong' } }),
  )
  await page.goto('/study')
  await expect(
    page.getByRole('region', { name: 'Past exams' }).getByText('Something went wrong'),
  ).toBeVisible()
})
