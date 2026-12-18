import { expect, test } from '@playwright/test'
import { appToday } from './today'

// Exam prep by lecture: the scope is chosen a lecture at a time, and a plan's lectures open in the course overview.
test('a plan is scoped by lecture, and its lectures open in the course overview', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Lecture planner')
  await page.getByLabel('Email').fill(`lectures-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const course = await post<{ id: string }>('/api/courses', { name: 'Astrodynamics' })
  const create = (title: string, lectureNumber: number | null) =>
    post<{ id: string }>('/api/pages', { courseId: course.id, title, type: 'lecture', lectureNumber })
  const kepler = await create('Kepler orbits', 1)
  await create('Orbital elements', 1)
  await create('Hohmann transfers', 2)
  await create('Constants', null)
  let proposed: { pages: { id: string; confidence: string | null }[] } | null = null
  await page.route('**/api/study/plans', (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    proposed = route.request().postDataJSON()
    return route.fulfill({ status: 503, json: { error: 'AI is not configured.' } })
  })

  // The scope by lecture: Lecture 2 out, Lecture 1 shaky (both its pages), then one of them changed: mixed.
  await page.goto('/study')
  await page.getByText('Exam scope and how well you know each page').click()
  await expect(page.getByText('2 of 2 lectures · 4 of 4 pages in scope')).toBeVisible()
  await page.getByRole('checkbox', { name: 'In the exam: Lecture 2' }).uncheck()
  await expect(page.getByRole('checkbox', { name: 'In the exam: Hohmann transfers' })).not.toBeChecked()
  await expect(page.getByText('1 of 2 lectures · 3 of 4 pages in scope')).toBeVisible()
  await page.getByLabel('How well you know Lecture 1').selectOption('shaky')
  await expect(page.getByLabel('How well you know Orbital elements')).toHaveValue('shaky')
  await page.getByLabel('How well you know Kepler orbits').selectOption('know')
  await expect(page.getByLabel('How well you know Lecture 1')).toHaveValue('mixed')
  // One page back in: the lecture is partly in the exam.
  await page.getByRole('checkbox', { name: 'In the exam: Hohmann transfers' }).check()
  await expect(page.getByRole('checkbox', { name: 'In the exam: Lecture 2' })).toBeChecked()
  await page.getByRole('button', { name: 'Propose a plan' }).click()
  await expect.poll(() => proposed?.pages.length).toBe(4)
  expect(proposed?.pages.find((p) => p.id === kepler.id)?.confidence).toBe('know')

  // A plan's lectures, from its page tasks and a task about a whole lecture, each open in the overview.
  const { plan } = await post<{ plan: { id: string } }>('/api/study/plans/import', {
    courseId: course.id,
    plan: {
      format: 'notecyclopedia-exam-plan',
      version: 1,
      title: 'Astro final',
      examDate: '2099-01-01',
      days: [
        {
          date: appToday(),
          items: [
            { focus: 'Read Kepler', page: { id: kepler.id, title: 'Kepler orbits' } },
            { focus: 'Formulas of lecture 2', lectureNumber: 2 },
          ],
        },
      ],
    },
  })
  await page.goto(`/study/${plan.id}`)
  const lectures = page.getByRole('navigation', { name: 'Lectures in this plan' })
  await expect(lectures.getByRole('link', { name: /^Lecture/ })).toHaveText(['Lecture 1', 'Lecture 2'])
  // The plan's list, the day's lectures, then the task's own chip.
  await expect(page.getByRole('link', { name: 'Lecture 2' })).toHaveCount(3)
  await page.getByRole('link', { name: 'Lecture 2' }).last().click()
  await expect(page).toHaveURL(new RegExp(`/courses/${course.id}/overview#overview-lecture-2$`))
  await expect(page.getByRole('region', { name: 'Lecture 2' })).toBeInViewport()
  await page.goBack()
  await lectures.getByRole('link', { name: 'Course overview' }).click()
  await expect(page.getByRole('heading', { name: 'Astrodynamics: overview' })).toBeVisible()
})
