import { expect, test } from '@playwright/test'

// No AI: today's question and the saved questions are answered here; the calculator and its problems are real.
test('Practise gathers today’s question, practice problems and saved questions in one place', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Practise hub user')
  await page.getByLabel('Email').fill(`practise-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const courseId = (
    (await (await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })).json()) as {
      id: string
    }
  ).id
  await page.request.post('/api/calculators', {
    data: {
      courseId,
      spec: {
        version: 1,
        name: 'Circular speed',
        inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6500, max: 9500, step: 1 }],
        constants: { mu: 398600.4418 },
        outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', precision: 3 }],
      },
    },
  })

  await page.route('**/api/daily/today', (route) =>
    route.fulfill({ json: { day: '2026-11-02', question: null } }),
  )
  const saved = (daily: boolean) => ({
    id: crypto.randomUUID(),
    pageId: '00000000-0000-4000-8000-000000000000',
    pageTitle: 'Lecture 1 notes',
    lectureNumber: 1,
    nodeId: 'h1',
    section: daily ? 'Hohmann transfer' : 'Orbits',
    question: daily ? 'Why does a Hohmann transfer need two burns?' : 'Why is the orbit an ellipse?',
    answer: 'Because.',
    rating: null,
    notesChanged: false,
    daily,
    createdAt: new Date().toISOString(),
  })
  await page.route(/\/api\/lectures\/quiz\/questions(\?.*)?$/, (route) =>
    route.fulfill({ json: [saved(true), saved(false)] }),
  )

  // The old address still leads here.
  await page.goto('/study/practice')
  await expect(page).toHaveURL(/\/practise/)
  await expect(page.getByRole('heading', { name: 'Practise', level: 1 })).toBeVisible()

  // No question yet today: a way to get one, and to all of them.
  const today = page.getByRole('region', { name: 'Today’s question' })
  await expect(today.getByText('No question yet today.')).toBeVisible()
  await expect(today.getByRole('link', { name: 'Get today’s question' })).toHaveAttribute('href', '/daily')

  // The course's calculators give practice problems right here.
  const problems = page.getByRole('region', { name: 'Practice problems' })
  await problems.getByRole('button', { name: 'Practice problem: Circular speed' }).click()
  await expect(page.getByRole('region', { name: 'Practice problem', exact: true })).toBeVisible()

  // Daily questions are among the saved questions, marked as such.
  const bank = page.getByRole('region', { name: 'Saved questions' })
  await expect(bank.getByRole('listitem', { name: /two burns/ }).getByText('Daily question')).toBeVisible()
  await expect(bank.getByRole('listitem', { name: /ellipse/ }).getByText('Daily question')).toHaveCount(0)
})
