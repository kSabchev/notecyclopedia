import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

// No AI: the example's values, the comparison and the plot all come from the calculator's formulas.
async function setUp(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Example reader')
  await page.getByLabel('Email').fill(`examples-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
  const course = (await (await page.request.post('/api/courses', { data: { name: 'Orbits' } })).json()) as {
    id: string
  }
  const calculator = (await (
    await page.request.post('/api/calculators', {
      data: {
        courseId: course.id,
        spec: {
          version: 1,
          name: 'Circular orbit',
          inputs: [
            { key: 'r', label: 'Orbit radius', unit: 'km', default: 7000, min: 6600, max: 42164 },
            { key: 'm', label: 'Satellite mass', unit: 'kg', default: 500 },
          ],
          constants: { mu: 398600 },
          outputs: [
            {
              key: 'v',
              label: 'Orbital speed',
              unit: 'km/s',
              expr: 'sqrt(mu / r)',
              explanation: 'Gravity provides the centripetal force.',
            },
          ],
        },
      },
    })
  ).json()) as { id: string }
  return { course, calculator }
}

test('an example opens a calculator with its own values, and reset goes back to them', async ({ page }) => {
  const { course, calculator } = await setUp(page)
  await page.goto(`/pages/new?courseId=${course.id}`)
  await page.locator('#page-title').fill('Circular orbits')
  await page.getByRole('button', { name: 'Calculator', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Insert calculator' })
  await dialog.getByLabel('Open with an example’s own values').check()
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect(dialog.getByText('Give the example a name and at least one value.')).toBeVisible()
  await dialog.getByLabel('Example name').fill('A higher orbit')
  await dialog.getByLabel('Orbit radius (km)').fill('8000 kg')
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect(dialog.getByText(/Check the value for Orbit radius/)).toBeVisible()
  // In metres, converted to the input's kilometres.
  await dialog.getByLabel('Orbit radius (km)').fill('8000000 m')
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect(dialog).toBeHidden()
  await page.getByRole('button', { name: 'Save revision' }).click()
  await expect(page.getByRole('heading', { name: 'Circular orbits' })).toBeVisible()
  await page.reload()

  const radius = page.getByRole('spinbutton', { name: 'Orbit radius' })
  await expect(page.getByText('Example: A higher orbit')).toBeVisible()
  await expect(radius).toHaveValue('8000')
  // Not given by the example: the default.
  await expect(page.getByRole('spinbutton', { name: 'Satellite mass' })).toHaveValue('500')
  await expect(page.getByText('7.059')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Reset to the example' })).toHaveCount(0)
  await radius.fill('9000')
  await page.getByRole('button', { name: 'Reset to the example' }).click()
  await expect(radius).toHaveValue('8000')
  await expect(page.getByRole('button', { name: 'Reset to the example' })).toHaveCount(0)

  // The saved calculator keeps its defaults.
  await page.goto(`/calculators/${calculator.id}`)
  await expect(radius).toHaveValue('7000')
  await radius.fill('7500')
  await page.getByRole('button', { name: 'Reset values' }).click()
  await expect(radius).toHaveValue('7000')
})

test('predict a change, compare it with the formula and the plot, then vary the input', async ({
  page,
}, testInfo) => {
  const { course, calculator } = await setUp(page)
  const { spec } = (await (await page.request.get(`/api/calculators/${calculator.id}`)).json()) as {
    spec: unknown
  }
  const made = (await (
    await page.request.post('/api/pages', {
      data: {
        courseId: course.id,
        title: 'Speed and radius',
        type: 'lecture',
        content: {
          type: 'doc',
          content: [
            {
              type: 'widget',
              attrs: {
                kind: 'plot',
                spec,
                plot: { x: 'r', y: ['v'], from: 6600, to: 42164 },
                example: { title: 'Low orbit', values: { r: 10000 } },
              },
            },
          ],
        },
      },
    })
  ).json()) as { id: string }
  await page.goto(`/pages/${made.id}`)
  await expect(page.getByText('Example: Low orbit')).toBeVisible()
  await page.getByRole('button', { name: 'Predict a change' }).click()
  const panel = page.getByRole('region', { name: 'Predict a change' })
  // It starts from the plot's input and the example's value.
  const compare = panel.getByRole('button', { name: 'Compare' })
  await expect(
    panel.getByText('If Orbit radius goes from 10000 km to 20000 km, what happens to Orbital speed?'),
  ).toBeVisible()
  await expect(compare).toBeDisabled()
  await expect(panel.getByText('sqrt(mu / r)')).toHaveCount(0)
  await panel.getByLabel('It goes up').check()
  await compare.click()
  // √(398600 / 10000) = 6.313 and √(398600 / 20000) = 4.464: the speed falls by √2.
  await expect(panel.getByText('✗ Not as you predicted. It goes down.')).toBeVisible()
  await expect(panel.getByText('6.313 km/s → 4.464 km/s')).toBeVisible()
  await expect(panel.getByText('(× 0.707)')).toBeVisible()
  await expect(panel.getByText('v = sqrt(mu / r)')).toBeVisible()
  await expect(panel.getByText('Gravity provides the centripetal force.')).toBeVisible()
  await expect(panel.getByRole('slider', { name: /Orbital speed .* against Orbit radius/ })).toBeVisible()
  // Varying the input keeps the plot, the marker and the computed value together.
  const vary = panel.getByRole('slider', { name: 'Vary Orbit radius' })
  await vary.focus()
  await page.keyboard.press('End')
  await expect(panel.getByText('Orbit radius = 42164 km → Orbital speed = 3.075 km/s')).toBeVisible()
  await panel.screenshot({ path: testInfo.outputPath('predict-desktop.png') })
  await page.setViewportSize({ width: 360, height: 800 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
  expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await panel.screenshot({ path: testInfo.outputPath('predict-360.png') })

  // An input the result does not depend on.
  await panel.getByRole('combobox', { name: 'Change' }).selectOption({ label: 'Satellite mass' })
  await panel.getByLabel('It stays the same').check()
  await compare.click()
  await expect(panel.getByText('✓ As you predicted.')).toBeVisible()
  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(panel).toHaveCount(0)
})
