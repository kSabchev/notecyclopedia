import { expect, test } from '@playwright/test'

// No AI: the saved questions are course questions, written here; suggestions come from the real server.
test('suggestions on Home and Practise start practice and follow the ratings', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Suggestion reader')
  await page.getByLabel('Email').fill(`picks-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const lecturePage = (await (
    await page.request.post('/api/pages', {
      data: {
        courseId: course.id,
        title: 'Kepler’s laws',
        type: 'lecture',
        lectureNumber: 2,
        content: { type: 'doc', content: [] },
      },
    })
  ).json()) as { id: string }

  // Nothing saved or rated yet: a place to start, opening the lecture.
  await page.reload()
  const picks = page.getByRole('region', { name: 'Suggested for today' })
  await expect(picks.getByText('A place to start')).toBeVisible()
  await picks.getByRole('link', { name: 'Open lecture' }).click()
  await expect(page).toHaveURL(`/pages/${lecturePage.id}`)

  for (const question of ['State Kepler’s third law.', 'What is an apsis?'])
    expect(
      (
        await page.request.post('/api/lectures/course-questions', {
          data: { pageId: lecturePage.id, question, answer: 'See the notes.' },
        })
      ).status(),
    ).toBe(201)

  // Two saved and not tried: Home links to practising that lecture.
  await page.goto('/')
  await expect(picks.getByText('2 saved questions not tried yet.')).toBeVisible()
  await picks.getByRole('link', { name: 'Practise: Lecture 2, Orbits' }).click()
  await expect(page).toHaveURL(new RegExp(`/practise\\?courseId=${course.id}&lecture=2`))

  // On Practise the same suggestion starts a round; a Not yet moves it up and changes the reason.
  await picks.getByRole('button', { name: 'Practise: Lecture 2, Orbits' }).click()
  const round = page.getByRole('region', { name: 'Practice round' }).last()
  await round.getByRole('button', { name: 'Show answer' }).first().click()
  await round.getByRole('button', { name: 'Not yet' }).first().click()
  await expect(picks.getByText('1 question marked “Not yet”.')).toBeVisible()

  // Progress in the course counts the rating, and starts a round of its lecture too.
  const progress = page.getByRole('region', { name: 'Your progress in this course' })
  await expect(progress.getByText('1 Not yet · 0 Got it · 1 not rated')).toBeVisible()
  await page.getByRole('button', { name: 'Close' }).first().click()
  await progress.getByRole('button', { name: 'Practise: Lecture 2' }).click()
  await expect(page.getByRole('region', { name: 'Practice round' }).last()).toBeInViewport()

  // At phone width nothing scrolls sideways.
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(picks.getByRole('button', { name: 'Practise: Lecture 2, Orbits' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

// No AI: a calculator's practice problems are checked in the browser; the first check of each counts.
test('practice problem results count in progress and suggestions', async ({ page }) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Problem solver')
  await page.getByLabel('Email').fill(`practice-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  await page.request.post('/api/pages', {
    data: {
      courseId: course.id,
      title: 'Circular orbits',
      type: 'lecture',
      lectureNumber: 3,
      content: { type: 'doc', content: [] },
    },
  })
  const made = await page.request.post('/api/calculators', {
    data: {
      courseId: course.id,
      lectureNumber: 3,
      spec: {
        version: 1,
        name: 'Circular speed',
        inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 42000 }],
        constants: { mu: 398600 },
        outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
      },
    },
  })
  expect(made.status()).toBe(201)

  await page.goto(`/practise?courseId=${course.id}&lecture=3`)
  await page.getByRole('button', { name: 'Practice problem: Circular speed' }).click()
  const problem = page.getByRole('region', { name: 'Practice problem' })
  const progress = page.getByRole('region', { name: 'Your progress in this course' })
  const picks = page.getByRole('region', { name: 'Suggested for today' })

  // A wrong answer is counted once: checking it again does not add a second result.
  await problem.getByLabel('Speed').fill('1')
  await problem.getByRole('button', { name: 'Check my answers' }).click()
  await expect(problem.getByText('Counted in your progress.')).toBeVisible()
  await expect(progress.getByText('Practice problems: 0 of 1 right in 2 weeks')).toBeVisible()
  await problem.getByLabel('Speed').fill('2')
  await problem.getByRole('button', { name: 'Check my answers' }).click()
  await expect(progress.getByText('Practice problems: 0 of 1 right in 2 weeks')).toBeVisible()

  // A second wrong problem makes a suggestion.
  await problem.getByRole('button', { name: 'New problem' }).click()
  await problem.getByLabel('Speed').fill('1')
  await problem.getByRole('button', { name: 'Check my answers' }).click()
  await expect(picks.getByText('2 wrong practice answers recently.')).toBeVisible()
  await expect(progress.getByText('Practice problems: 0 of 2 right in 2 weeks')).toBeVisible()
  // With no saved questions, Practise goes to the lecture's problems rather than starting an empty round.
  await picks.getByRole('button', { name: 'Practise: Lecture 3, Orbits' }).click()
  await expect(page.getByRole('heading', { name: 'Practice problems' })).toBeInViewport()
  await expect(page.getByRole('button', { name: 'Show answer' })).toHaveCount(0)

  // After the solution is shown, a check is not counted.
  await problem.getByRole('button', { name: 'New problem' }).click()
  await problem.getByRole('button', { name: 'Show solution' }).click()
  await problem.getByLabel('Speed').fill('1')
  await problem.getByRole('button', { name: 'Check my answers' }).click()
  await expect(problem.getByText('1 of 1 right').or(problem.getByText('0 of 1 right'))).toBeVisible()
  await expect(problem.getByText('Counted in your progress.')).toHaveCount(0)
  await expect(progress.getByText('Practice problems: 0 of 2 right in 2 weeks')).toBeVisible()

  // At phone width nothing scrolls sideways.
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(progress.getByText('Practice problems: 0 of 2 right in 2 weeks')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
