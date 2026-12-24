import type { ExamPlan } from '@nc/shared'
import { addDays } from '@nc/study'
import { expect, test } from '@playwright/test'
import { appToday } from './today'

// No AI: the plan is imported, and its coverage and changes are worked out from it.
test('a plan shows what it covers, and changes are previewed before they are applied', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Planner')
  await page.getByLabel('Email').fill(`review-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const titles = ['Kepler orbits', 'Hohmann transfers', 'Orbit perturbations']
  const pages: { id: string; title: string }[] = []
  for (const [i, title] of titles.entries())
    pages.push(
      (await (
        await page.request.post('/api/pages', {
          data: { courseId: course.id, title, type: 'lecture', lectureNumber: i + 1 },
        })
      ).json()) as { id: string; title: string },
    )
  const today = appToday()
  const { plan } = (await (
    await page.request.post('/api/study/plans/import', {
      data: {
        courseId: course.id,
        keepProgress: true,
        plan: {
          format: 'notecyclopedia-exam-plan',
          version: 1,
          title: 'Orbits exam',
          examDate: addDays(today, 3),
          minutesPerDay: 30,
          days: [
            {
              date: addDays(today, -1),
              items: [
                { focus: 'Read about orbits', page: pages[0], done: true },
                { focus: 'Rework the examples', page: pages[1] },
              ],
            },
          ],
        },
      },
    })
  ).json()) as { plan: ExamPlan }
  await page.goto(`/study/${plan.id}`)
  const review = page.getByRole('region', { name: 'What the plan covers' })
  await expect(review.getByText('2 of 3 lectures in the exam have a task.')).toBeVisible()
  const lectures = review.getByRole('list', { name: 'Lectures in the exam' }).getByRole('listitem')
  await expect(lectures).toHaveText([
    /Lecture 1 1 of 1 task done/,
    /Lecture 2 0 of 1 task done/,
    /Lecture 3 not in the plan/,
  ])

  await review.getByText('2 suggested changes').click()
  const late = review.getByRole('checkbox', { name: /Rework the examples/ })
  const gap = review.getByRole('checkbox', { name: /Orbit perturbations/ })
  await expect(late).toBeChecked()
  await expect(review.getByText(/^Move to .* \(≈ 5 min\)$/)).toBeVisible()
  await expect(review.getByText(/^Add on .* \(≈ 5 min\)$/)).toBeVisible()
  await review.screenshot({ path: testInfo.outputPath('review-desktop.png') })
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await review.screenshot({ path: testInfo.outputPath('review-360.png') })
  await page.setViewportSize({ width: 1366, height: 800 })

  // Only what is ticked is applied, and the preview changed nothing until then.
  const saved = async () =>
    ((await (await page.request.get(`/api/study/plans/${plan.id}`)).json()) as ExamPlan).days
  expect(await saved()).toEqual(plan.days)
  await gap.uncheck()
  await expect(review.getByText('Left out', { exact: true })).toBeVisible()
  await review.getByRole('button', { name: 'Apply 1 change' }).click()
  await expect(review.getByText('1 suggested change')).toBeVisible()
  await expect.poll(async () => (await saved()).length).toBe(2)
  const [yesterday, next] = await saved()
  expect(yesterday?.items.map((i) => [i.focus, i.done])).toEqual([['Read about orbits', true]])
  expect(next?.items.map((i) => [i.focus, i.done])).toEqual([['Rework the examples', false]])
  expect((next?.date ?? '') >= today).toBe(true)

  // Undo puts the plan back.
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(review.getByText('2 suggested changes')).toBeVisible()
  await expect.poll(saved).toEqual(plan.days)
})
