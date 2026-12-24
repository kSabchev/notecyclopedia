import type { Browser } from '@playwright/test'
import { expect, test } from './fixtures'

async function signedIn(browser: Browser, name: string) {
  const page = await (await browser.newContext()).newPage()
  const email = `course-q-${crypto.randomUUID()}@example.test`
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Email').fill(email)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  return { page, email }
}

// No AI: a professor writes a course question; a student practises it, and their rating is their own.
test('course questions: written by an editor, practised by every member at no AI cost', async ({
  browser,
}) => {
  test.slow()
  const { page: professor } = await signedIn(browser, 'Professor')
  const { page: student, email: studentEmail } = await signedIn(browser, 'Student')
  const courseId = (
    (await (await professor.request.post('/api/courses', { data: { name: 'Astrodynamics' } })).json()) as {
      id: string
    }
  ).id
  await professor.request.post(`/api/courses/${courseId}/members`, {
    data: { email: studentEmail, role: 'viewer' },
  })
  await professor.request.post('/api/pages', {
    data: {
      courseId,
      title: 'Kepler orbits',
      type: 'lecture',
      lectureNumber: 1,
      content: { type: 'doc', content: [] },
    },
  })

  // The professor writes one for the course.
  await professor.goto(`/practise?courseId=${courseId}`)
  await professor.getByRole('button', { name: 'Write a course question' }).click()
  const form = professor.getByRole('form', { name: 'Write a course question' })
  await form.getByLabel('About the page').selectOption({ label: 'Lecture 1 · Kepler orbits' })
  await form.getByLabel('Question').fill('State Kepler’s third law.')
  await form
    .getByLabel('Answer')
    .fill('The square of the period is proportional to the cube of the semi-major axis.')
  await form.getByRole('button', { name: 'Add to the course' }).click()
  await expect(form.getByText(/Added\. Members see it/)).toBeVisible()
  const bank = professor.getByRole('region', { name: 'Saved questions' })
  await expect(bank.getByRole('listitem', { name: 'State Kepler’s third law.' })).toContainText(
    'Course question',
  )

  // The student has it too: labelled, not theirs to delete, and practised without AI.
  await student.goto(`/practise?courseId=${courseId}`)
  const studentBank = student.getByRole('region', { name: 'Saved questions' })
  const item = studentBank.getByRole('listitem', { name: 'State Kepler’s third law.' })
  await expect(item).toContainText('Course question')
  await expect(item.getByRole('button', { name: 'Delete' })).toHaveCount(0)
  await expect(item.getByRole('button', { name: 'Edit for everyone' })).toHaveCount(0)
  await expect(student.getByRole('button', { name: 'Write a course question' })).toHaveCount(0)
  await student.getByRole('button', { name: 'Practise', exact: true }).click()
  const round = student.getByRole('region', { name: 'Practice round' }).last()
  await expect(round.getByText('Saved questions, no AI cost')).toBeVisible()
  await round.getByRole('button', { name: 'Show answer' }).first().click()
  await round.getByRole('button', { name: 'Not yet' }).click()

  // The professor corrects it; the student's copy has the new text and keeps Not yet.
  await professor.reload()
  const own = bank.getByRole('listitem', { name: 'State Kepler’s third law.' })
  await own.getByRole('button', { name: 'Edit for everyone' }).click()
  await own.getByLabel('Question').fill('State Kepler’s third law, with its formula.')
  await own.getByRole('button', { name: 'Save' }).click()
  await expect(
    bank.getByRole('listitem', { name: 'State Kepler’s third law, with its formula.' }),
  ).toBeVisible()
  await expect(own).toHaveCount(0)

  await student.reload()
  const updated = studentBank.getByRole('listitem', { name: 'State Kepler’s third law, with its formula.' })
  await expect(updated).toContainText('Not yet')
  // The professor's own rating is untouched.
  await expect(
    bank.getByRole('listitem', { name: 'State Kepler’s third law, with its formula.' }),
  ).not.toContainText('Not yet')
})
