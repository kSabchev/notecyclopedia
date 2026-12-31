import { readFile } from 'node:fs/promises'
import { expect, test } from './fixtures'

test('a calculator shows its theory and steps, and exports to HTML and Excel', async ({ page }, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Calculator test user')
  await page.getByLabel('Email').fill(`calc-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const created = await page.request.post('/api/calculators', {
    data: {
      spec: {
        version: 1,
        name: 'Projectile motion',
        theory:
          'Horizontal speed is constant; vertically the projectile accelerates downward at g.\n\nAir drag is ignored.',
        inputs: [
          { key: 'v0', label: 'Initial speed', unit: 'm/s', default: 20 },
          { key: 'theta', label: 'Angle', unit: 'deg', default: 30 },
          { key: 'g', label: 'Gravity', unit: 'm/s²', default: 9.81 },
        ],
        outputs: [
          {
            key: 'T',
            label: 'Flight time',
            unit: 's',
            expr: '2 * v0 * sin(theta deg) / g',
            explanation: 'Twice the time to reach the top.',
          },
          { key: 'R', label: 'Range', unit: 'm', expr: 'v0 * cos(theta deg) * T' },
        ],
      },
    },
  })
  expect(created.ok()).toBe(true)
  const { id } = (await created.json()) as { id: string }

  await page.goto(`/calculators/${id}`)
  await expect(page.getByRole('heading', { name: 'Theory' })).toBeVisible()
  await expect(page.getByText('Air drag is ignored.')).toBeVisible()
  const steps = page.getByRole('region', { name: 'Step-by-step solution' })
  await expect(steps.getByText('Twice the time to reach the top.')).toBeVisible()
  await expect(steps.getByText('= 2 * (20 m/s) * sin(30°) / (9.81 m/s²)')).toBeVisible()
  await expect(steps.getByText('= 2.039 s')).toBeVisible()
  const next = steps.getByRole('button', { name: 'Next step' })
  const back = steps.getByRole('button', { name: 'Back', exact: true })
  await expect(back).toBeDisabled()
  await expect(steps.getByText('Range', { exact: true })).toHaveCount(0)
  await next.click()
  await expect(steps.getByText('Step 2 of 2')).toBeVisible()
  await expect(next).toBeDisabled()
  await expect(steps.getByText('= 35.312 m')).toBeVisible()
  await expect(steps.getByText(/Later steps use the unrounded results/)).toBeVisible()
  // Steps follow the inputs.
  await page.getByLabel('Initial speed').fill('10')
  await expect(steps.getByText('= 8.828 m')).toBeVisible()
  await back.click()
  await expect(steps.getByText('= 2 * (10 m/s) * sin(30°) / (9.81 m/s²)')).toBeVisible()
  const viewport = page.viewportSize()
  await page.setViewportSize({ width: 360, height: 800 })
  await steps.scrollIntoViewIfNeeded()
  await steps.screenshot({ path: testInfo.outputPath('guided.png') })
  await steps.getByRole('button', { name: 'Reveal all steps' }).click()
  await expect(steps.getByText('= 1.019 s')).toBeVisible()
  await expect(steps.getByText('= 8.828 m')).toBeVisible()
  expect(await steps.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await steps.getByRole('button', { name: 'One step at a time' }).click()
  await page.getByLabel('Initial speed').clear()
  await expect(steps.getByText(/Check the inputs/)).toBeVisible()
  await expect(steps.getByRole('list')).toHaveCount(0)
  await steps.screenshot({ path: testInfo.outputPath('invalid.png') })
  await page.getByLabel('Initial speed').fill('10')
  await expect(steps.getByText('Step 1 of 2')).toBeVisible()
  if (viewport) await page.setViewportSize(viewport)
  await steps.screenshot({ path: testInfo.outputPath('desktop.png') })
  await page.screenshot({ path: testInfo.outputPath('calculator.png'), fullPage: true })

  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Theory' })).toHaveValue(/Air drag is ignored\./)
  await expect(page.getByRole('textbox', { name: 'Explanation (why this step)' }).first()).toHaveValue(
    'Twice the time to reach the top.',
  )
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()

  const xlsx = page.waitForEvent('download')
  await page.getByRole('link', { name: '.xlsx' }).click()
  const workbook = await xlsx
  expect(workbook.suggestedFilename()).toBe('projectile-motion.xlsx')
  // An .xlsx file is a zip archive.
  expect((await readFile(await workbook.path())).subarray(0, 2).toString()).toBe('PK')

  const html = page.waitForEvent('download')
  await page.getByRole('link', { name: '.html' }).click()
  const page2 = await readFile(await (await html).path(), 'utf8')
  expect(page2).toContain('<h2>Step-by-step solution</h2>')
  expect(page2).toContain('Later steps use the unrounded results.')
  expect(page2).toContain('Air drag is ignored.')
})

// Claude is not called in tests: the review is answered here; the checks, editor and saving are real.
test('a calculator is checked automatically, and an AI correction is edited and saved', async ({
  page,
}, testInfo) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Calculator check user')
  await page.getByLabel('Email').fill(`calc-check-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')

  const spec = {
    version: 1,
    name: 'Circular orbit',
    inputs: [
      { key: 'r', label: 'Radius', unit: 'km', default: 7000 },
      { key: 'mu', label: 'Gravitational parameter', unit: 'km³/s²', default: 398600 },
    ],
    outputs: [{ key: 'v', label: 'Speed', unit: 'km/s', expr: 'mu / r^2' }],
  }
  const scaled = await page.request.post('/api/calculators', {
    data: {
      spec: {
        ...spec,
        name: 'Speed in metres per second',
        outputs: [{ key: 'v', label: 'Speed', unit: 'm/s', expr: 'sqrt(mu / r)' }],
      },
    },
  })
  expect(scaled.ok()).toBe(true)
  await page.goto(`/calculators/${(await scaled.json()).id}`)
  const scaleNote = page.getByText(
    'Check the unit for Speed. To express this formula’s result in m/s, multiply by 1000.',
  )
  await expect(scaleNote).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await scaleNote.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: test.info().outputPath('scale.png') })
  await page.setViewportSize({ width: 1366, height: 800 })

  // "%" followed by + or − is a remainder since math.js 15: the checks say so and how to write either meaning.
  const percent = await page.request.post('/api/calculators', {
    data: {
      spec: {
        version: 1,
        name: 'Growth factor',
        inputs: [{ key: 'rate', label: 'Rate', default: 5 }],
        outputs: [{ key: 'f', label: 'Factor', expr: 'rate% + 1' }],
      },
    },
  })
  expect(percent.ok()).toBe(true)
  await page.goto(`/calculators/${(await percent.json()).id}`)
  const percentNote = page
    .getByRole('region', { name: 'Automatic checks' })
    .getByText('Factor: “%” followed by + or − is read as a remainder, so 5% + 1 is 5 mod 1.', {
      exact: false,
    })
  await expect(percentNote).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await percentNote.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: test.info().outputPath('percent.png') })
  await page.setViewportSize({ width: 1366, height: 800 })

  // A conversion written the wrong way round (×3.6 instead of ÷3.6) is pointed out, with what it should be.
  const reversed = await page.request.post('/api/calculators', {
    data: {
      spec: {
        version: 1,
        name: 'Speed conversion',
        inputs: [{ key: 'v_kmh', label: 'Speed', unit: 'km/h', default: 72 }],
        outputs: [{ key: 'v', label: 'Speed in m/s', unit: 'm/s', expr: 'v_kmh * 3.6' }],
      },
    },
  })
  expect(reversed.ok()).toBe(true)
  await page.goto(`/calculators/${(await reversed.json()).id}`)
  const reversedNote = page
    .getByRole('region', { name: 'Automatic checks' })
    .getByText('Speed in m/s converts the wrong way: m/s needs ÷3.6 here, but the formula has ×3.6.')
  await expect(reversedNote).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await reversedNote.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: test.info().outputPath('conversion.png') })
  await page.setViewportSize({ width: 1366, height: 800 })

  const created = await page.request.post('/api/calculators', { data: { spec } })
  const { id } = (await created.json()) as { id: string }

  await page.goto(`/calculators/${id}`)
  const checks = page.getByRole('region', { name: 'Automatic checks' })
  await expect(checks.getByText('Speed: the formula gives m / s^2, but the unit is km/s.')).toBeVisible()

  // The first answer is one the server kept from an earlier identical request; Generate again asks for a new one.
  const asked: string[] = []
  await page.route(new RegExp(`/api/ai/calculators/${id}/review`), (route) => {
    asked.push(route.request().url())
    return route.fulfill({
      json: {
        rememberedAt: asked.length === 1 ? new Date(Date.now() - 3 * 60_000).toISOString() : null,
        findings: [
          { severity: 'error', key: 'v', message: 'This is the gravitational acceleration, not the speed.' },
        ],
        revised: {
          ...spec,
          outputs: [
            {
              key: 'v',
              label: 'Speed',
              unit: 'km/s',
              expr: 'sqrt(mu / r)',
              explanation: 'Gravity provides the centripetal force.',
            },
          ],
        },
        revisedChecks: [],
        usage: null,
      },
    })
  })
  await page.getByRole('button', { name: 'Check formulas with AI' }).click()
  const review = page.getByRole('region', { name: 'AI check' })
  await expect(review.getByText('This is the gravitational acceleration, not the speed.')).toBeVisible()
  await expect(
    page.getByText('From 3 minutes ago, kept from your earlier request: no credits used.'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Generate again' }).click()
  await expect(page.getByRole('button', { name: 'Generate again' })).toHaveCount(0)
  expect(asked.map((url) => new URL(url).search)).toEqual(['', '?fresh=1'])
  // Each change shows what it was and what it becomes.
  await expect(review.getByRole('listitem').filter({ hasText: 'formula' })).toHaveText(
    /formula\s*mu \/ r\^2\s*sqrt\(mu \/ r\)$/,
  )
  await expect(review.getByRole('listitem').filter({ hasText: 'explanation' })).toContainText(
    'Gravity provides the centripetal force.',
  )

  await page.screenshot({ path: testInfo.outputPath('calculator-review.png'), fullPage: true })
  await review.getByRole('button', { name: 'Edit with these changes' }).click()
  await expect(page.getByText('The proposed changes are in the editor.', { exact: false })).toBeVisible()
  // The units now add up; μ is still an input, which the checks point out.
  const muCheck =
    'Gravitational parameter (mu) is a physical constant, not a value you change per problem: make it a constant.'
  await expect(checks.getByRole('listitem')).toHaveCount(1)
  await expect(checks.getByRole('listitem')).toContainText(muCheck)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()

  const saved = (await (await page.request.get(`/api/calculators/${id}`)).json()) as {
    spec: { outputs: { expr: string; explanation?: string }[] }
  }
  expect(saved.spec.outputs[0]).toMatchObject({
    expr: 'sqrt(mu / r)',
    explanation: 'Gravity provides the centripetal force.',
  })

  // One click turns μ into a constant (same key, so the formula stays), to review and save.
  await checks.getByRole('button', { name: 'Make it a constant' }).click()
  await expect(checks).toHaveCount(0)
  await expect(page.getByLabel('Default value')).toHaveCount(1)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Automatic checks' })).toHaveCount(0)
  const constant = (await (await page.request.get(`/api/calculators/${id}`)).json()) as {
    spec: { inputs: { key: string }[]; constants: Record<string, number>; constantMetadata: unknown }
  }
  expect(constant.spec.inputs.map((input) => input.key)).toEqual(['r'])
  expect(constant.spec.constants).toEqual({ mu: 398600 })
  expect(constant.spec.constantMetadata).toEqual({
    mu: { name: 'Gravitational parameter', symbol: 'μ', unit: 'km³/s²' },
  })
})
