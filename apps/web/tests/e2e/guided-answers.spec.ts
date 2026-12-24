import { expect, test } from '@playwright/test'

// No AI: hints, units, rounding and carried mistakes all come from the calculator's formulas.
test('working through a practice problem: hints, units, a carried mistake and what counts', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Step solver')
  await page.getByLabel('Email').fill(`guided-${crypto.randomUUID()}@example.test`)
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
  const mu = 398600.4418
  const mistake = 'Did you leave the speed in metres per second?'
  const made = await page.request.post('/api/calculators', {
    data: {
      courseId: course.id,
      lectureNumber: 3,
      spec: {
        version: 1,
        name: 'Circular orbit',
        inputs: [{ key: 'r', label: 'Radius', unit: 'km', default: 7000, min: 6600, max: 42000 }],
        constants: { mu },
        constantMetadata: { mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' } },
        outputs: [
          {
            key: 'v',
            label: 'Speed',
            unit: 'km/s',
            expr: 'sqrt(mu / r)',
            explanation: 'Gravity provides the centripetal force.',
            thousandHigh: mistake,
          },
          { key: 'T', label: 'Period', unit: 's', expr: '2 * pi * r / v', precision: 1 },
        ],
      },
    },
  })
  expect(made.status()).toBe(201)

  await page.goto(`/practise?courseId=${course.id}&lecture=3`)
  await page.getByRole('button', { name: 'Practice problem: Circular orbit' }).click()
  const panel = page.getByRole('region', { name: 'Practice problem', exact: true })
  const progress = page.getByRole('region', { name: 'Your progress in this course' })
  const step = (label: string) =>
    panel.getByRole('listitem').filter({ has: page.getByRole('textbox', { name: label, exact: true }) })
  const speed = step('Speed')
  const period = step('Period')
  const check = () => panel.getByRole('button', { name: 'Check my answers' }).click()
  const exact = async () => {
    const given = await panel.getByRole('list', { name: 'Given' }).textContent()
    const r = Number(given?.match(/([\d.]+)\s*km/)?.[1])
    return { r, v: Math.sqrt(mu / r), T: 2 * Math.PI * r * Math.sqrt(r / mu) }
  }
  const fits = async () => {
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }

  // The first step alone, in another unit: right, and nothing is counted before the problem is finished.
  let { r, v, T } = await exact()
  await speed.getByRole('textbox').fill(`${(v * 1000).toFixed(1)} m/s`)
  await check()
  await expect(speed.getByText('✓ Correct')).toBeVisible()
  await expect(panel.getByText('1 of 1 right')).toBeVisible()
  await expect(panel.getByText('Counted in your progress.')).toHaveCount(0)
  // The second step keeps the first one's mark; all right without help counts as right.
  await period.getByRole('textbox').fill(`${T / 60} min`)
  await expect(speed.getByText('✓ Correct')).toBeVisible()
  await check()
  await expect(panel.getByText('2 of 2 right')).toBeVisible()
  await expect(progress.getByText('Practice problems: 1 of 1 right in 2 weeks')).toBeVisible()

  // Another with new numbers starts clean, with the focus at its top.
  await panel.getByRole('button', { name: 'Another with new numbers' }).click()
  await expect(panel.getByRole('heading', { name: 'Practice problem' })).toBeFocused()
  await expect(speed.getByRole('textbox')).toHaveValue('')
  const before = r
  ;({ r, v, T } = await exact())
  expect(r).not.toBe(before)

  // An unknown unit is neither right nor wrong. A unit of something else, or a wrong step, is wrong.
  await speed.getByRole('textbox').fill('7 blorp')
  await check()
  await expect(speed.getByText('That unit is not recognised.')).toBeVisible()
  await expect(panel.getByText('Counted in your progress.')).toHaveCount(0)
  // Twice the speed gives half the period: the second answer is right for the first, wrong one.
  await speed.getByRole('textbox').fill(String(2 * v))
  await period.getByRole('textbox').fill(String(T / 2))
  await check()
  await expect(speed.getByText('✗ Not quite')).toBeVisible()
  await expect(period.getByText('This follows from your answer for “Speed”')).toBeVisible()
  await expect(progress.getByText('Practice problems: 1 of 2 right in 2 weeks')).toBeVisible()
  await panel.screenshot({ path: testInfo.outputPath('carried-desktop.png') })
  await page.setViewportSize({ width: 360, height: 800 })
  await fits()
  await panel.screenshot({ path: testInfo.outputPath('carried-360.png') })
  // Correcting the first step clears both marks, and putting it right later does not count again.
  await speed.getByRole('textbox').fill(String(v))
  await expect(period.getByText('✗ Not quite')).toHaveCount(0)
  await period.getByRole('textbox').fill(String(T))
  await check()
  await expect(panel.getByText('2 of 2 right')).toBeVisible()
  await expect(progress.getByText('Practice problems: 1 of 2 right in 2 weeks')).toBeVisible()

  // Hints come one at a time, and only for the step asked about.
  await panel.getByRole('button', { name: 'New problem' }).click()
  ;({ r, v, T } = await exact())
  await speed.getByRole('button', { name: 'Hint' }).click()
  await expect(speed.getByText('Gravity provides the centripetal force.')).toBeVisible()
  await expect(speed.getByText('Gravitational parameter')).toBeVisible()
  await expect(speed.getByText('v = sqrt(mu / r)')).toHaveCount(0)
  await speed.getByRole('button', { name: 'Show formula' }).click()
  await expect(speed.getByText('v = sqrt(mu / r)')).toBeVisible()
  await expect(speed.getByText(`= ${Number(v.toFixed(3))} km/s`)).toHaveCount(0)
  await speed.getByRole('button', { name: 'Show this step' }).click()
  await expect(speed.getByText(`= ${Number(v.toFixed(3))} km/s`)).toBeVisible()
  await period.getByRole('button', { name: 'Hint' }).click()
  await expect(period.getByText('an earlier step')).toBeVisible()
  await fits()
  await panel.screenshot({ path: testInfo.outputPath('hints-360.png') })
  // A known mistake explains itself and offers another problem. On a step already shown it does not count.
  await speed.getByRole('textbox').fill(String(v * 1000))
  await check()
  await expect(speed.getByText(mistake)).toBeVisible()
  await expect(panel.getByRole('button', { name: 'Another with new numbers' })).toBeVisible()
  // Right after hints does not count either.
  await speed.getByRole('textbox').fill(String(v))
  await period.getByRole('textbox').fill(String(T))
  await check()
  await expect(panel.getByText('2 of 2 right')).toBeVisible()
  await expect(panel.getByText('Counted in your progress.')).toHaveCount(0)
  await expect(progress.getByText('Practice problems: 1 of 2 right in 2 weeks')).toBeVisible()
  await speed.getByRole('button', { name: 'Hide help' }).click()
  await expect(speed.getByText('v = sqrt(mu / r)')).toHaveCount(0)
})
