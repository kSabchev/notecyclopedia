import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

// Claude is not called in tests: the article draft and the quiz are answered here, the rest of the app is real.
const draft = {
  title: 'Kepler orbits',
  tags: ['orbits'],
  content: {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'The orbit equation' }] },
      {
        type: 'paragraph',
        content: [{ type: 'text', text: 'A planet moves on an ellipse with the Sun at a focus.' }],
      },
    ],
  },
}

test('a lecture card makes a wiki article from its original, links to it, and quizzes you on it', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Lecture article user')
  await page.getByLabel('Email').fill(`lecture-article-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (
    await page.request.post('/api/courses', { data: { name: 'Astrodynamics' } })
  ).json()) as { id: string }

  // Lecture 1's original, uploaded and indexed.
  await page.goto('/files')
  await expect(page.getByLabel('Search uploads')).toBeVisible()
  await page.getByLabel('Upload to course').selectOption({ label: 'Astrodynamics' })
  await page.getByLabel('Original of lecture (optional)').fill('1')
  await page.locator('input[type="file"]').setInputFiles({
    name: 'lecture-1-kepler.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# Kepler orbits\n\nA planet moves on an ellipse with the Sun at a focus.'),
  })
  await expect(page.getByRole('row').filter({ hasText: 'lecture-1-kepler.md' })).toBeVisible()
  // Background jobs are off in tests, so uploads stay queued: the list reports this one as indexed, as it would be.
  await page.route(/\/api\/files\?/, async (route) => {
    const files = (await (await route.fetch()).json()) as { status: string }[]
    await route.fulfill({ json: files.map((f) => ({ ...f, status: 'indexed' })) })
  })

  let drafts = 0
  await page.route(/\/api\/files\/[^/]+\/article-plan/, (route) =>
    route.fulfill({
      json: { parts: 1, chars: 80, maxParts: 8, estimateUsd: 0.01, pageCount: null, pages: null },
    }),
  )
  await page.route(/\/api\/files\/[^/]+\/article-draft/, (route) => {
    drafts++
    return route.fulfill({ json: { ...draft, rememberedAt: null } })
  })
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.goto('/lectures')
  const card = page.getByRole('listitem', { name: 'Lecture 1' })
  await expect(card.getByRole('link', { name: /lecture-1-kepler\.md/ })).toBeVisible()
  // No pages yet: nothing to quiz on.
  await expect(card.getByText('No pages for this lecture yet.')).toBeVisible()
  await expect(card.getByRole('button', { name: 'Quiz me on this lecture' })).toHaveCount(0)
  await card.getByRole('button', { name: 'Article from the original' }).click()

  // The draft opens for review in place of the lectures, numbered with the lecture.
  await expect(page.getByText('Review article draft')).toBeVisible()
  await expect(page.getByLabel('Title')).toHaveValue('Kepler orbits')
  await expect(page.getByLabel('Lecture number')).toHaveValue('1')
  await page.getByRole('button', { name: 'Accept and create article' }).click()
  await expect(page.getByRole('heading', { name: 'Kepler orbits' })).toBeVisible()
  expect(drafts).toBe(1)

  await page.getByRole('tab', { name: 'Source files' }).click()
  const refs = page.getByRole('region', { name: 'Reference list' })
  const citation = '[1] lecture-1-kepler.md — Astrodynamics · Lecture 1 · Kepler orbits'
  await expect(refs.getByRole('textbox')).toHaveValue(citation)
  await page.evaluate(() => {
    let value = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          value = text
        },
        readText: async () => value,
      },
    })
  })
  await refs.getByRole('button', { name: 'Copy references' }).click()
  await expect(refs.getByText('References copied.')).toBeVisible()
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(citation)
  const pending = page.waitForEvent('download')
  await refs.getByRole('button', { name: 'Download BibTeX' }).click()
  const file = await pending
  expect(file.suggestedFilename()).toBe('Kepler-orbits.bib')
  const bib = await readFile(await file.path(), 'utf8')
  expect(bib).toContain('title = {{lecture-1-kepler.md}}')
  expect(bib.match(/@misc/g)).toHaveLength(1)
  await refs.screenshot({ path: test.info().outputPath('refs.png') })
  const desktop = page.viewportSize()
  await page.setViewportSize({ width: 360, height: 800 })
  await refs.screenshot({ path: test.info().outputPath('refs-mobile.png') })
  expect(await refs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('Denied')
    }
  })
  await refs.getByRole('button', { name: 'Copy references' }).click()
  await expect(refs.getByText('Select and copy the references above.')).toBeVisible()
  await expect(refs.getByRole('textbox')).toHaveValue(citation)
  if (desktop) await page.setViewportSize(desktop)

  // Back on Lectures the card links to its article instead of offering another, and lists it only once.
  await page.goto('/lectures')
  await expect(card.getByRole('link', { name: 'Article: Kepler orbits' })).toBeVisible()
  await expect(card.getByText('No pages for this lecture yet.')).toHaveCount(0)
  await expect(card.getByRole('button', { name: 'Article from the original' })).toHaveCount(0)
  await expect(card.getByRole('link', { name: 'Kepler orbits', exact: true })).toHaveCount(0)

  // Its pages make a quiz, only when asked: AI writes questions the first time, then saved ones come first.
  const question = (id: string, text: string, answer: string) => ({
    id,
    pageId: 'p',
    pageTitle: 'Kepler orbits',
    nodeId: null,
    section: 'Kepler orbits',
    question: text,
    answer,
    rating: null,
    createdAt: new Date().toISOString(),
  })
  const quizzes: boolean[] = []
  await page.route(/\/api\/lectures\/quiz(\?|$)/, (route) => {
    const fresh = route.request().url().includes('fresh=1')
    quizzes.push(fresh)
    const n = quizzes.length
    return route.fulfill({
      json:
        n === 1 || fresh
          ? {
              questions: [
                question(`q${n}a`, `Where is the Sun on the ellipse? (${n})`, 'At one focus.'),
                question(`q${n}b`, 'What would a circular orbit look like here?', 'Both foci together.'),
              ],
              fromBank: false,
              usage: { costUsd: 0.004 },
            }
          : {
              questions: [question('q1a', 'Where is the Sun on the ellipse? (1)', 'At one focus.')],
              fromBank: true,
              usage: null,
            },
    })
  })
  const ratings: unknown[] = []
  await page.route(/\/api\/lectures\/quiz\/questions\//, (route) => {
    ratings.push([route.request().url().split('/').pop(), route.request().postDataJSON().rating])
    return route.fulfill({ status: 204 })
  })
  let saved = 0
  await page.route(/\/api\/lectures\/quiz\/stats/, (route) =>
    route.fulfill({
      json: saved ? [{ courseId: course.id, lectureNumber: 1, saved, toRevisit: 1 }] : [],
    }),
  )
  expect(quizzes).toHaveLength(0)
  await card.getByRole('button', { name: 'Quiz me on this lecture' }).click()
  const quiz = card.getByRole('region', { name: 'Lecture quiz' })
  await expect(quiz.getByText('Where is the Sun on the ellipse? (1)')).toBeVisible()
  await expect(quiz.getByText('≈ $0.004')).toBeVisible()
  await expect(quiz.getByText('At one focus.')).toHaveCount(0)
  await expect(quiz.getByRole('button', { name: 'Not yet' })).toHaveCount(0)

  // Shown, an answer can be marked; pressing again clears it.
  await quiz.getByRole('button', { name: 'Show answer' }).first().click()
  await expect(quiz.getByText('At one focus.')).toBeVisible()
  const notYet = quiz.getByRole('button', { name: 'Not yet' })
  await notYet.click()
  await expect(notYet).toHaveAttribute('aria-pressed', 'true')
  expect(ratings).toEqual([['q1a', 'missed']])

  // New questions start with their answers hidden again.
  await quiz.getByRole('button', { name: 'New questions' }).click()
  await expect(quiz.getByText('Where is the Sun on the ellipse? (2)')).toBeVisible()
  expect(quizzes).toEqual([false, true])
  await expect(quiz.getByText('At one focus.')).toHaveCount(0)

  // Closed, the card counts the saved questions; asking again practises them, at no cost.
  saved = 4
  await quiz.getByRole('button', { name: 'Close' }).click()
  await page.reload()
  await expect(card.getByText('Saved: 4 · to revisit: 1')).toBeVisible()
  await card.getByRole('button', { name: 'Quiz me on this lecture' }).click()
  await expect(quiz.getByText('Saved questions, no AI cost')).toBeVisible()
  await expect(quiz.getByText('Where is the Sun on the ellipse? (1)')).toBeVisible()
})
