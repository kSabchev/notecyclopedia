import { expect, test } from '@playwright/test'
import { appToday } from './today'

// The plan as the place you study from: each day's lectures with what to study from, minutes per task against the
// minutes a day, and one-click actions. Claude is not called: the quiz is answered here.
test('a plan day shows its lectures, its minutes against the minutes a day, and one-click actions', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Plan studier')
  await page.getByLabel('Email').fill(`plan-study-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const course = await post<{ id: string }>('/api/courses', { name: 'Astrodynamics' })
  const words = (n: number) => ({
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'orbit '.repeat(n) }] }],
  })
  // About 40 minutes: 2,000 words and 10 formulas.
  const kepler = await post<{ id: string }>('/api/pages', {
    courseId: course.id,
    title: 'Kepler orbits',
    type: 'lecture',
    lectureNumber: 1,
    content: {
      type: 'doc',
      content: [
        ...words(2000).content,
        ...Array.from({ length: 10 }, () => ({ type: 'formula', attrs: { latex: 'v = \\sqrt{\\mu / r}' } })),
      ],
    },
  })
  await post('/api/pages', {
    courseId: course.id,
    title: 'Orbit examples',
    type: 'seminar',
    lectureNumber: 1,
    content: words(300),
  })
  const hohmann = await post<{ id: string }>('/api/pages', {
    courseId: course.id,
    title: 'Hohmann transfers',
    type: 'lecture',
    lectureNumber: 2,
    content: words(1000),
  })
  // Lecture 1's original.
  await page.goto('/files')
  await page.getByLabel('Upload to course').selectOption({ label: 'Astrodynamics' })
  await page.getByLabel('Original of lecture (optional)').fill('1')
  await page.locator('input[type="file"]').setInputFiles({
    name: 'lecture-1-slides.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
  })
  await expect(page.getByRole('row').filter({ hasText: 'lecture-1-slides.pdf' })).toBeVisible()

  const { plan } = await post<{ plan: { id: string } }>('/api/study/plans/import', {
    courseId: course.id,
    plan: {
      format: 'notecyclopedia-exam-plan',
      version: 1,
      title: 'Astro final',
      examDate: '2099-01-01',
      minutesPerDay: 60,
      days: [
        {
          date: appToday(),
          items: [
            { focus: 'Read Kepler', page: { id: kepler.id, title: 'Kepler orbits' } },
            { focus: 'Hohmann examples', page: { id: hohmann.id, title: 'Hohmann transfers' } },
            { focus: 'Mock exam' },
          ],
        },
      ],
    },
  })
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  const quizzes: string[] = []
  await page.route(/\/api\/lectures\/quiz(\?|$)/, (route) => {
    quizzes.push(route.request().postDataJSON().lectureNumber)
    return route.fulfill({
      json: {
        questions: [
          {
            id: 'q1',
            pageId: hohmann.id,
            pageTitle: 'Hohmann transfers',
            nodeId: null,
            section: 'Hohmann transfers',
            question: 'Why two burns?',
            answer: 'One to leave, one to circularise.',
            rating: null,
            createdAt: new Date().toISOString(),
          },
        ],
        fromBank: false,
        usage: { costUsd: 0.004 },
      },
    })
  })
  await page.goto(`/study/${plan.id}`)
  const day = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: /Today/ }) })

  // The day's lectures, with what to study from: the original, the pages and the example problems.
  const lecture1 = day.getByRole('region', { name: 'Lecture 1' })
  await expect(
    lecture1.getByRole('link', { name: 'Open the original: lecture-1-slides.pdf' }),
  ).toHaveAttribute('href', /\/api\/files\/.+\/download\?inline=1/)
  await expect(lecture1.getByRole('link', { name: 'Kepler orbits' })).toBeVisible()
  await expect(lecture1.getByText('Example problems:')).toBeVisible()
  await expect(lecture1.getByRole('link', { name: 'Orbit examples' })).toBeVisible()
  await expect(
    day.getByRole('region', { name: 'Lecture 2' }).getByRole('link', { name: 'Hohmann transfers' }),
  ).toBeVisible()

  // Minutes per task, and the day against the minutes a day: 40 + 10 + 30 for the mock exam is over 60.
  await expect(day.getByText('≈ 40 min', { exact: true })).toBeVisible()
  await expect(day.getByText('≈ 10 min', { exact: true })).toBeVisible()
  await expect(day.getByText(/≈ 80 of 60 min/)).toContainText('More than the minutes a day')
  await page.getByLabel('Minutes a day').fill('90')
  await page.getByLabel('Minutes a day').press('Enter')
  await expect(day.getByText('≈ 80 of 90 min')).toBeVisible()
  // Ticked off, a task no longer weighs on the day; the minutes a day are kept.
  await day.getByRole('checkbox', { name: 'Read Kepler' }).check()
  await expect(day.getByText('≈ 40 of 90 min')).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('Minutes a day')).toHaveValue('90')

  // One click: a quiz on a lecture without saved questions, and the tutor about the task's page.
  const start = day.getByRole('button', { name: 'Quiz me on this: Lecture 2' })
  for (const width of [1366, 360]) {
    await page.setViewportSize({ width, height: 800 })
    // On the phone the student has just scrolled far enough to tap the action.
    await start.evaluate((el, phone) => el.scrollIntoView({ block: phone ? 'end' : 'center' }), width === 360)
    const before = await page.evaluate(() => window.scrollY)
    await start.click()
    const question = day.getByText('Why two burns?')
    await expect(question).toBeVisible()
    await expect(question).toBeInViewport({ ratio: 1 })
    await expect(day.getByRole('button', { name: 'Show answer' })).toBeInViewport({ ratio: 1 })
    if (width === 1366) expect(await page.evaluate(() => window.scrollY)).toBe(before)
    expect(quizzes).toEqual(width === 1366 ? [2] : [2, 2])
    await page.screenshot({ path: test.info().outputPath(`quiz-${width}.png`), animations: 'disabled' })
    await day.getByRole('button', { name: 'Close' }).click()
    await expect(question).toHaveCount(0)
  }
  const tutor = day.getByRole('link', { name: 'Ask the tutor: Hohmann transfers' })
  await expect(tutor).toHaveAttribute('href', new RegExp(`mode=tutor.*pageId=${hohmann.id}`))
  await expect(tutor).toHaveAttribute('href', /Hohmann/)
})
