import type { MockExam } from '@nc/shared'
import { expect, test } from '@playwright/test'

// Claude is not called in tests: the exam runs on the real server, and only the grading is answered here.
test('a mock exam: answered against the clock, kept over a reload, graded and reviewed', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Exam candidate')
  await page.getByLabel('Email').fill(`mock-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const url = `/study/mock?courseId=${course.id}`

  // Nothing to draw on yet.
  await page.goto('/study')
  await page.getByRole('link', { name: 'Open mock exams' }).click()
  await expect(page.getByText(/Nothing to make an exam from yet/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start the clock' })).toBeDisabled()

  for (const n of [1, 2]) {
    const { id } = (await (
      await page.request.post('/api/pages', {
        data: {
          courseId: course.id,
          title: `Topic ${n}`,
          type: 'lecture',
          lectureNumber: n,
          content: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Notes' }] }],
          },
        },
      })
    ).json()) as { id: string }
    await page.request.post('/api/lectures/course-questions', {
      data: { pageId: id, question: `What is topic ${n}?`, answer: `Model answer ${n}` },
    })
  }
  await page.request.post('/api/calculators', {
    data: {
      courseId: course.id,
      lectureNumber: 2,
      spec: {
        version: 1,
        name: 'Circular speed',
        inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 42000 }],
        constants: { mu: 398600 },
        outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
      },
    },
  })

  await page.goto(url)
  await expect(page.getByText(/Only 3 questions are available/)).toBeVisible()
  // Leaving a lecture out changes what is available.
  await page.getByLabel(/Lecture 1/).uncheck()
  await expect(page.getByText(/Only 2 questions are available/)).toBeVisible()
  await page.getByLabel(/Lecture 1/).check()
  await expect(page.getByLabel('Minutes')).toHaveValue('30')
  await page.getByRole('button', { name: 'Start the clock' }).click()
  await expect(page).toHaveURL(/\/study\/mock\/[0-9a-f-]{36}$/)
  const id = page.url().split('/').pop() as string
  const timer = page.getByRole('timer', { name: 'Time left' })
  await expect(timer).toHaveText(/^(30:00|29:\d\d)$/)
  await expect(page.getByText('Model answer')).toHaveCount(0)

  // Typed answers are saved by themselves, and a reload brings them back with the time that is left.
  const items = page.getByRole('listitem').filter({ has: page.getByRole('textbox') })
  await expect(items).toHaveCount(3)
  const first = items.filter({ hasText: 'What is topic 1?' }).getByRole('textbox')
  const second = items.filter({ hasText: 'What is topic 2?' }).getByRole('textbox')
  await first.fill('It is about areas.')
  await expect(page.getByText('Saved', { exact: true })).toBeVisible()
  // Leaving straight after typing still saves.
  await second.fill('Two burns.')
  await page.reload()
  await expect(first).toHaveValue('It is about areas.')
  await expect(second).toHaveValue('Two burns.')
  await expect(timer).toHaveText(/^29:\d\d$/)

  // A save that fails says so, keeps the text and can be sent again.
  await page.route('**/api/mock-exams/*/answers/*', (route) => route.abort())
  await second.fill('Two burns, half an orbit apart.')
  await expect(page.getByText(/Not saved/)).toBeVisible()
  await page.unroute('**/api/mock-exams/*/answers/*')
  await page.getByRole('button', { name: 'Save again' }).click()
  await expect(page.getByText(/Not saved/)).toHaveCount(0)
  await page.screenshot({ path: testInfo.outputPath('answering-desktop.png'), fullPage: true })
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.screenshot({ path: testInfo.outputPath('answering-360.png'), fullPage: true })

  // Grading fails (AI is not set up here): the answers are safe, and can be marked by hand.
  await page.getByRole('button', { name: 'Submit for grading' }).click()
  const dialog = page.getByRole('dialog', { name: 'Submit this exam?' })
  await expect(dialog.getByText(/1 answer is empty/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Submit for grading' }).click()
  await expect(page.getByRole('heading', { name: 'Mock exam review' })).toBeVisible()
  await expect(page.getByText(/safe but not graded yet/)).toBeVisible()
  const answer = page.getByRole('list', { name: 'Answers' }).locator(':scope > li')
  const topic1 = answer.filter({ hasText: 'What is topic 1?' })
  await expect(topic1.getByText('Model answer 1')).toBeVisible()
  await expect(topic1.getByText('Not graded')).toBeVisible()
  await topic1.getByRole('button', { name: 'Correct', exact: true }).click()
  await expect(topic1.getByText('✓ Correct · your mark')).toBeVisible()

  // Trying again, now answered by the stand-in.
  const exam = (await (await page.request.get(`/api/mock-exams/${id}`)).json()) as MockExam
  const byText = (text: string) => exam.questions.find((q) => q.question === text)?.id as string
  const calculation = exam.questions.find((q) => q.calculation)?.id as string
  const graded: MockExam = {
    ...exam,
    gradedAt: new Date().toISOString(),
    results: {
      [byText('What is topic 1?')]: { grade: 'partly', feedback: 'Name the law.', override: 'correct' },
      [byText('What is topic 2?')]: { grade: 'partly', feedback: 'Say why the second burn is needed.' },
      [calculation]: { grade: 'incorrect', feedback: null },
    },
  }
  await page.route(`**/api/mock-exams/${id}/submit`, (route) => route.fulfill({ json: graded }))
  await page.getByRole('button', { name: 'Grade with AI' }).click()
  await expect(page.getByText('1 correct · 1 partly · 1 incorrect')).toBeVisible()
  const topic2 = answer.filter({ hasText: 'What is topic 2?' })
  await expect(topic2.getByText('~ Partly · AI-graded')).toBeVisible()
  await expect(topic2.getByText('Say why the second burn is needed.')).toBeVisible()
  await expect(
    answer.filter({ hasText: 'Circular speed' }).getByText(/Speed: v = sqrt\(mu \/ r\) =/),
  ).toBeVisible()
  // What to go back to: lecture 2 only, since lecture 1 was marked correct by hand.
  const back = page.getByRole('region', { name: 'Go back to' })
  await expect(back.getByRole('listitem')).toHaveCount(1)
  await expect(back.getByRole('link', { name: 'Practise: Lecture 2' })).toHaveAttribute('href', /lecture=2/)
  await page.screenshot({ path: testInfo.outputPath('review-360.png'), fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  await page.setViewportSize({ width: 1366, height: 800 })
  await page.screenshot({ path: testInfo.outputPath('review-desktop.png'), fullPage: true })

  // Progress shows it apart from ratings.
  await page.goto(`/practise?courseId=${course.id}`)
  const progress = page.getByRole('region', { name: 'Your progress in this course' })
  await expect(progress.getByText('Counted apart from your own ratings.')).toBeVisible()
  await expect(progress.getByText(/1 correct · 0 partly · 0 incorrect · 2 not graded/)).toBeVisible()
  await page.goto(`/study/mock/${id}`)
  await page.getByRole('button', { name: 'Delete exam' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete exam' }).click()
  await expect(page.getByText('No mock exams yet.')).toBeVisible()
})

test('when the time is up the answers are locked and kept', async ({ page }) => {
  const id = crypto.randomUUID()
  const questionId = crypto.randomUUID()
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Late candidate')
  await page.getByLabel('Email').fill(`late-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const saves: string[] = []
  const exam: MockExam = {
    id,
    courseId: crypto.randomUUID(),
    lectures: null,
    minutes: 30,
    // The device's clock does not matter: only the time the server says is left.
    startedAt: '2020-01-01T00:00:00.000Z',
    submittedAt: null,
    gradedAt: null,
    remainingMs: 4000,
    questions: [
      {
        id: questionId,
        pageId: null,
        pageTitle: 'T',
        nodeId: null,
        section: null,
        lectureNumber: 1,
        question: 'Why?',
        calculation: null,
        expected: null,
        computed: null,
      },
    ],
    answers: {},
    results: {},
    usage: null,
  }
  await page.route(`**/api/mock-exams/${id}`, (route) => route.fulfill({ json: exam }))
  await page.route('**/api/mock-exams/*/answers/*', (route) => {
    saves.push(route.request().postDataJSON().answer)
    return route.fulfill({ status: 204 })
  })
  await page.goto(`/study/mock/${id}`)
  const answer = page.getByRole('textbox', { name: 'Your answer to question 1' })
  await answer.fill('Because')
  await expect(page.getByRole('timer')).toHaveText('00:00')
  await expect(page.getByText('Your answers are kept as they are.')).toBeVisible()
  await expect(answer).not.toBeEditable()
  await expect(answer).toHaveValue('Because')
  expect(saves.at(-1)).toBe('Because')
  await expect(page.getByRole('button', { name: 'Submit for grading' })).toBeEnabled()
})
