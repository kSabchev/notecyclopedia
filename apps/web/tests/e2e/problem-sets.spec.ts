import { expect, test } from '@playwright/test'

// No AI: the variants, the numbers and the key all come from the calculators.
test('problem sets: variants per group or per student, a matching answer key, and printing', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Teaching assistant')
  await page.getByLabel('Email').fill(`sets-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const mu = 398600.4418
  const calc = (spec: unknown) => page.request.post('/api/calculators', { data: { spec } })
  await calc({
    version: 1,
    name: 'Circular speed',
    inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6500, max: 9500, step: 1 }],
    constants: { mu },
    outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'sqrt(mu / r)', precision: 3 }],
  })
  await calc({
    version: 1,
    name: 'Orbital period',
    inputs: [{ key: 'a', label: 'Semi-major axis', unit: 'km', default: 7000 }],
    constants: { mu },
    outputs: [{ key: 'T', label: 'Period', unit: 's', expr: '2 * pi * sqrt(a^3 / mu)', precision: 1 }],
  })

  await page.goto('/calculators')
  await page.getByRole('tab', { name: 'Problem sets' }).click()
  await expect(page).toHaveURL(/\/calculators\/sets/)
  await expect(page.getByText('Choose at least one calculator to see the sheets.')).toBeVisible()
  await page.getByLabel('Title').fill('Seminar 3')
  await page.getByRole('checkbox', { name: 'Circular speed' }).check()
  await page.getByRole('checkbox', { name: 'Orbital period' }).check()
  await page.getByLabel('Number of variants').fill('3')

  // Three variants, each with both problems and blanks for the answers.
  const sheets = page.getByRole('article')
  await expect(sheets).toHaveCount(3)
  await expect(page.getByText('Variants: 3 · problems in each: 2')).toBeVisible()
  const first = page.getByRole('article', { name: 'Seminar 3: Variant 1' })
  await expect(first.getByText('Name:')).toBeVisible()
  await expect(first.getByRole('heading', { name: '2. Orbital period' })).toBeVisible()
  const radiusOf = async () =>
    Number(
      (await first.getByRole('list', { name: 'Given' }).first().textContent())?.match(/([\d.]+)\s*km/)?.[1],
    )
  const r = await radiusOf()
  expect(r).toBeGreaterThanOrEqual(6500)
  expect(r).toBeLessThanOrEqual(9500)
  // Variants differ.
  const second = await page
    .getByRole('article', { name: 'Seminar 3: Variant 2' })
    .getByRole('list', { name: 'Given' })
    .first()
    .textContent()
  expect(second).not.toBe(await first.getByRole('list', { name: 'Given' }).first().textContent())

  // The key gives the exact answers for the same numbers, with the steps unless they are turned off.
  await page.getByRole('radio', { name: 'Answer key' }).click()
  const key = page.getByRole('article', { name: 'Seminar 3: Variant 1' })
  await expect(key.getByText('Answer key: Variant 1')).toBeVisible()
  // In the answers (and again at the end of the steps).
  await expect(key.getByText(`${Number(Math.sqrt(mu / r).toFixed(3))} km/s`).first()).toBeVisible()
  await expect(key.getByText('Step-by-step solution').first()).toBeVisible()
  await page.getByLabel('With the step-by-step solutions').uncheck()
  await expect(key.getByText('Step-by-step solution')).toHaveCount(0)

  // The address keeps the set: a reload gives the same numbers; a new code gives new ones.
  await page.reload()
  await expect(page.getByRole('article')).toHaveCount(3)
  expect(await radiusOf()).toBe(r)
  await page.getByRole('button', { name: 'New code' }).click()
  await expect.poll(radiusOf).not.toBe(r)

  // One variant per student, named on the sheet.
  await page.getByRole('radio', { name: 'One per student' }).check()
  await expect(page.getByText('Add at least one student name.')).toBeVisible()
  await page.getByLabel('Students, one name per line').fill('Ana Petrova\nBoris Ivanov')
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByRole('article', { name: 'Seminar 3: Boris Ivanov' })).toBeVisible()

  // Printing: each button shows its view and opens the print dialog; in print only the sheets are shown.
  await page.evaluate(() => {
    const w = window as unknown as { printed: number }
    w.printed = 0
    window.print = () => {
      w.printed++
    }
  })
  await page.getByRole('button', { name: 'Print problem sheets' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(1)
  await expect(page.getByRole('radio', { name: 'Problem sheets' })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Print answer key' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { printed: number }).printed)).toBe(2)
  await expect(page.getByRole('radio', { name: 'Answer key' })).toHaveAttribute('aria-checked', 'true')
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeHidden()
  await expect(page.getByRole('region', { name: 'Set up the problem set' })).toBeHidden()
  await expect(page.getByRole('button', { name: 'Print answer key' })).toBeHidden()
  await expect(page.getByRole('article', { name: 'Seminar 3: Ana Petrova' })).toBeVisible()
})
