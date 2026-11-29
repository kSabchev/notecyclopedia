import { expect, test } from '@playwright/test'

const text = (t: string) => ({ type: 'text', text: t })
const h = (id: string, t: string, level = 2) => ({
  type: 'heading',
  attrs: { id, level },
  content: [text(t)],
})

// No AI: the overview is assembled from the notes.
test('course overview: concepts, formulas and notation by lecture, at three levels, with stars', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Overviewer')
  await page.getByLabel('Email').fill(`overview-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const post = async <T>(url: string, data: unknown) =>
    (await (await page.request.post(url, { data })).json()) as T
  const course = await post<{ id: string }>('/api/courses', { name: 'Astrodynamics' })
  const create = (title: string, lectureNumber: number | null, content: unknown[]) =>
    post<{ id: string }>('/api/pages', {
      courseId: course.id,
      title,
      type: 'lecture',
      lectureNumber,
      content: { type: 'doc', content },
    })
  await create('Kepler orbits', 1, [
    h('h-ellipse', 'Ellipse'),
    {
      type: 'paragraph',
      content: [
        text('An orbit is an ellipse with eccentricity '),
        { type: 'mathInline', attrs: { latex: 'e < 1' } },
        text('. The body sits at a focus.'),
      ],
    },
    h('h-detail', 'Focal distance', 3),
    { type: 'paragraph', content: [text('The focus is ae from the centre.')] },
    {
      type: 'formula',
      attrs: { id: 'f-orbit', latex: 'r = \\frac{p}{1 + e\\cos\\nu}', label: 'Orbit equation' },
    },
    { type: 'formula', attrs: { id: 'f-raw', latex: 'p = a(1 - e^2)' } },
  ])
  await create('Hohmann transfers', 2, [
    h('h-transfer', 'Transfer ellipse'),
    { type: 'paragraph', content: [text('Two burns move between circular orbits.')] },
  ])
  await post('/api/calculators', {
    courseId: course.id,
    lectureNumber: 1,
    spec: {
      version: 1,
      name: 'Circular speed',
      inputs: [{ key: 'r', label: 'Orbit radius', unit: 'km', default: 7000 }],
      constants: { mu: 398600.4418 },
      constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
      outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)' }],
    },
  })

  // From the course, the Overview button.
  await page.goto(`/courses/${course.id}`)
  await page.getByRole('link', { name: 'Overview' }).click()
  await expect(page.getByRole('heading', { name: 'Astrodynamics: overview' })).toBeVisible()
  const start = page.getByRole('navigation', { name: 'Start here' })
  await expect(start.getByRole('link', { name: 'Lecture 1' })).toBeVisible()
  await expect(start.getByText('Kepler orbits · concepts: 2 · formulas: 2')).toBeVisible()

  // Exam (the default): top-level concepts with their first sentence, labelled formulas, notation.
  const one = page.getByRole('region', { name: 'Lecture 1' })
  await expect(one.getByRole('link', { name: 'Ellipse' })).toHaveAttribute('href', /#h-ellipse$/)
  await expect(one.getByText('An orbit is an ellipse with eccentricity')).toBeVisible()
  await expect(one.locator('.katex').first()).toBeVisible()
  await expect(one.getByText('The body sits at a focus')).toHaveCount(0)
  await expect(one.getByRole('link', { name: 'Focal distance' })).toHaveCount(0)
  await expect(one.getByText('Orbit equation')).toBeVisible()
  // The unlabelled formula is left out, with a prompt to label it.
  await expect(one.getByText('Formulas without a label: 1.')).toBeVisible()
  await expect(one.getByRole('link', { name: 'Add a label in “Kepler orbits”' })).toBeVisible()
  const notation = one.getByRole('table', { name: 'Notation' })
  await expect(notation.getByRole('row', { name: /μ Gravitational parameter km³\/s²/ })).toBeVisible()
  await expect(notation.getByRole('row', { name: /r Orbit radius km/ })).toBeVisible()

  // Everything: subsections and every formula.
  await page.getByRole('radio', { name: 'Everything' }).click()
  await expect(one.getByRole('link', { name: 'Focal distance' })).toBeVisible()
  await expect(
    one.getByRole('list', { name: 'Pages' }).getByRole('link', { name: 'Kepler orbits' }),
  ).toBeVisible()

  // One minute: only what is starred or pinned. Star a concept and pin a formula; both are kept.
  await page.getByRole('radio', { name: '1 minute' }).click()
  await expect(page.getByText('Nothing is marked as key yet.')).toBeVisible()
  await expect(one.getByText('Nothing marked as key in this lecture.')).toBeVisible()
  await page.getByRole('radio', { name: 'Exam' }).click()
  await one.getByRole('button', { name: 'Mark “Ellipse” as a key concept' }).click()
  await one.getByRole('button', { name: 'Pin to home' }).first().click()
  await page.getByRole('radio', { name: '1 minute' }).click()
  await expect(one.getByRole('link', { name: 'Ellipse' })).toBeVisible()
  await expect(one.getByText('Orbit equation')).toBeVisible()
  await expect(
    page.getByRole('region', { name: 'Lecture 2' }).getByText('Nothing marked as key'),
  ).toBeVisible()
  await page.reload()
  await expect(one.getByRole('button', { name: 'Remove the key-concept star from “Ellipse”' })).toBeVisible()
  await expect(one.getByText('Orbit equation')).toBeVisible()

  // In print, only the sheet: no controls, no prompts.
  await page.getByRole('radio', { name: 'Exam' }).click()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('radio', { name: 'Exam' })).toBeHidden()
  await expect(one.getByText('Formulas without a label: 1.')).toBeHidden()
  await expect(one.getByText('Orbit equation')).toBeVisible()
})
