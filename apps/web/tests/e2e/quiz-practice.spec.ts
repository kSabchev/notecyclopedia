import { expect, test } from '@playwright/test'

// Saved questions come from Claude, which tests do not call: the quiz endpoints are answered here, the rest is real.
const question = (
  id: string,
  lectureNumber: number,
  text: string,
  rating: string | null = null,
  notesChanged = false,
) => ({
  id,
  pageId: '00000000-0000-4000-8000-000000000000',
  pageTitle: `Lecture ${lectureNumber} notes`,
  lectureNumber,
  nodeId: 'h1',
  section: 'Orbits',
  question: text,
  answer: `Answer to: ${text}`,
  rating,
  notesChanged,
  createdAt: new Date().toISOString(),
})

test('Practise: saved questions in rounds without AI, listed by lecture, filtered, searched and deleted', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Practice user')
  await page.getByLabel('Email').fill(`practice-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (
    await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })
  ).json()) as { id: string }

  const notes = await page.request.post('/api/pages', {
    data: {
      courseId: course.id,
      title: 'Lecture 1 notes',
      type: 'note',
      lectureNumber: 1,
      content: { type: 'doc', content: [] },
    },
  })
  expect(notes.ok()).toBe(true)
  let failSave = true
  let releaseSave!: () => void
  const pendingSave = new Promise<void>((resolve) => {
    releaseSave = resolve
  })
  let bank = [
    { ...question('q1', 1, 'Why is the orbit an ellipse?', 'missed'), pageId: (await notes.json()).id },
    question('q2', 1, 'What does the second law say about speed?', 'got'),
    question('q3', 2, 'Why do transfers use two burns?', null, true),
  ]
  await page.route(/\/api\/lectures\/quiz\/stats/, (route) =>
    route.fulfill({
      json: [1, 2]
        .map((n) => ({
          courseId: course.id,
          lectureNumber: n,
          saved: bank.filter((q) => q.lectureNumber === n).length,
          toRevisit: bank.filter((q) => q.lectureNumber === n && q.rating === 'missed').length,
        }))
        .filter((s) => s.saved),
    }),
  )
  const lists: URLSearchParams[] = []
  await page.route(/\/api\/lectures\/quiz\/questions(\?|\/)/, async (route) => {
    const url = new URL(route.request().url())
    if (route.request().method() === 'DELETE') {
      const id = url.pathname.split('/').pop()
      bank = bank.filter((q) => q.id !== id)
      return route.fulfill({ status: 204 })
    }
    if (route.request().method() === 'PATCH') {
      if (failSave) {
        failSave = false
        await pendingSave
        return route.fulfill({ status: 503, json: { error: 'Try again' } })
      }
      const item = bank.find((q) => q.id === url.pathname.split('/').pop())
      if (!item) return route.fulfill({ status: 404 })
      item.rating = route.request().postDataJSON().rating
      return route.fulfill({ status: 204 })
    }
    lists.push(url.searchParams)
    const filter = url.searchParams.get('filter')
    const lecture = Number(url.searchParams.get('lectureNumber')) || null
    const q = url.searchParams.get('q')?.toLowerCase()
    return route.fulfill({
      json: bank.filter(
        (x) =>
          (filter === 'all' || (filter === 'unrated' ? x.rating === null : x.rating === filter)) &&
          (!lecture || x.lectureNumber === lecture) &&
          (!q || x.question.toLowerCase().includes(q)),
      ),
    })
  })
  const rounds: unknown[] = []
  await page.route(/\/api\/lectures\/quiz\/practice/, (route) => {
    const body = route.request().postDataJSON() as { lectureNumber: number | null }
    rounds.push(body.lectureNumber)
    const due = bank.filter(
      (q) => q.rating !== 'got' && (!body.lectureNumber || q.lectureNumber === body.lectureNumber),
    )
    return route.fulfill({ json: { questions: due, fromBank: true, usage: null } })
  })

  // From Exam prep, which counts the saved questions.
  await page.goto('/study')
  const practice = page.getByRole('navigation', { name: 'Practise', exact: true })
  await expect(practice.getByText('Saved: 3 · to revisit: 1')).toBeVisible()
  await practice.getByRole('link', { name: 'Practise saved questions' }).click()
  await expect(page.getByRole('heading', { name: 'Practise', level: 1 })).toBeVisible()
  await expect(page).toHaveURL(/\/practise/)

  // The bank, by lecture; answers hidden until asked for.
  const bankSection = page.getByRole('region', { name: 'Saved questions' })
  await expect(bankSection.getByRole('heading', { name: 'Lecture 1' })).toBeVisible()
  await expect(bankSection.getByRole('heading', { name: 'Lecture 2' })).toBeVisible()
  const ellipse = bankSection.getByRole('listitem', { name: 'Why is the orbit an ellipse?' })
  await expect(ellipse.getByText('Not yet')).toBeVisible()
  await expect(ellipse.getByText('Answer to: Why is the orbit an ellipse?')).toHaveCount(0)
  await ellipse.getByRole('button', { name: 'Show answer' }).click()
  await expect(ellipse.getByText('Answer to: Why is the orbit an ellipse?')).toBeVisible()

  // A question whose notes changed since says so.
  const burnsItem = bankSection.getByRole('listitem', { name: 'Why do transfers use two burns?' })
  await expect(burnsItem.getByText(/Notes changed since/)).toBeVisible()
  await expect(ellipse.getByText(/Notes changed since/)).toHaveCount(0)

  // Filtered and searched.
  await bankSection.getByRole('button', { name: 'To revisit' }).click()
  await expect(bankSection.getByRole('listitem')).toHaveCount(1)
  await bankSection.getByRole('button', { name: 'All' }).click()
  await bankSection.getByLabel('Search questions').fill('burns')
  await expect(bankSection.getByRole('listitem')).toHaveCount(1)
  await expect(bankSection.getByText('Why do transfers use two burns?')).toBeVisible()
  await bankSection.getByLabel('Search questions').fill('')

  // A round mixed from the whole course, at no cost; one answer marked.
  await page.getByRole('button', { name: 'Practise', exact: true }).click()
  const round = page.getByRole('region', { name: 'Practice round' }).last()
  await expect(round.getByText('Saved questions, no AI cost')).toBeVisible()
  await expect(round.getByText('Why do transfers use two burns?')).toBeVisible()
  await expect(round.getByText(/Notes changed since/)).toHaveCount(1)
  expect(rounds).toEqual([null])
  await round.getByRole('button', { name: 'Show answer' }).first().click()
  await round.getByRole('button', { name: 'Got it' }).click()
  await expect(round.getByRole('button', { name: 'Got it' })).toBeDisabled()
  await round.screenshot({ path: test.info().outputPath('round-pending.png') })
  releaseSave()
  await expect(page.getByRole('alert')).toBeVisible()
  await round.locator('..').screenshot({ path: test.info().outputPath('round-desktop.png') })
  await expect(round.getByRole('button', { name: 'Not yet' })).toHaveAttribute('aria-pressed', 'true')
  await round.getByRole('button', { name: 'Got it' }).click()
  await expect(round.getByRole('button', { name: 'Got it' })).toHaveAttribute('aria-pressed', 'true')
  await expect(ellipse.getByText('Got it')).toBeVisible()
  await expect(page.getByText('Saved: 3 · to revisit: 0')).toBeVisible()
  await round.getByRole('button', { name: 'Not yet' }).click()
  await expect(ellipse.getByText('Not yet')).toBeVisible()
  await expect(round.getByRole('link', { name: 'Lecture 1 notes' })).toBeVisible()

  // One lecture only, as a plan task or a lecture card links to it.
  await page.getByRole('combobox', { name: /^Lecture/ }).selectOption({ label: 'Lecture 2' })
  await expect(page).toHaveURL(/lecture=2/)
  await expect(bankSection.getByRole('heading', { name: 'Lecture 1' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Practise', exact: true }).click()
  expect(rounds).toEqual([null, 2])

  // A bad question is deleted, after asking.
  await page.getByRole('combobox', { name: /^Lecture/ }).selectOption({ label: 'All lectures (mixed)' })
  const burns = bankSection.getByRole('listitem', { name: 'Why do transfers use two burns?' })
  await burns.getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete' }).last().click()
  await expect(burns).toHaveCount(0)
  await expect(page.getByText('Saved: 2 · to revisit: 1')).toBeVisible()

  // It fits a phone.
  await page.setViewportSize({ width: 360, height: 800 })
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  await page.getByRole('button', { name: 'Practise', exact: true }).click()
  await round.getByRole('button', { name: 'Show answer' }).first().click()
  const source = round.getByRole('link', { name: 'Lecture 1 notes' })
  await source.scrollIntoViewIfNeeded()
  await round.screenshot({ path: test.info().outputPath('round-mobile.png') })
  await source.click()
  await expect(page.getByRole('heading', { name: 'Lecture 1 notes' })).toBeVisible()
})
