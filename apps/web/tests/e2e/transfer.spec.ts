import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

async function signUp(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('Transfer test user')
  await page.getByLabel('Email').fill(`transfer-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
}

/** The value next to a label in the list of values. */
const row = (page: Page, label: string) =>
  page.locator('dt').getByText(label, { exact: true }).locator('xpath=following-sibling::dd')

test('insert a transfer diagram, change both orbits and save them in the page', async ({ page }) => {
  await signUp(page)
  await page.getByRole('button', { name: 'New course' }).click()
  await page.getByLabel('Course name').fill('Astrodynamics')
  await page.getByRole('button', { name: 'Create', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Astrodynamics' })).toBeVisible()

  await page.getByRole('link', { name: 'New page' }).click()
  await page.locator('#page-title').fill('Raising an orbit')
  await page.getByRole('button', { name: 'Calculator', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Insert calculator' })
  await dialog.getByLabel('Transfer diagram').check()
  await expect(dialog.getByText(/Starts as a transfer from a 300 km orbit/)).toBeVisible()
  await dialog.getByRole('button', { name: 'Insert' }).click()

  // It starts from low Earth orbit to geostationary orbit.
  await expect(row(page, 'Total Δv')).toHaveText('3.893 km/s')
  // A small raise, from 7000 km to 7500 km, saved as the block's transfer.
  await page.getByLabel('First orbit radius (km)').fill('7000')
  await page.getByLabel('Target orbit radius (km)').fill('7500')
  await expect(page.getByLabel('Target orbit radius (km)')).toHaveAccessibleDescription('Altitude 1122 km')
  await page.getByRole('button', { name: 'Save transfer' }).click()
  await expect(page.getByRole('button', { name: 'Save transfer' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Save revision' }).click()
  await expect(page.getByRole('heading', { name: 'Raising an orbit' })).toBeVisible()

  await page.reload()
  await expect(page.getByLabel('First orbit radius (km)')).toHaveValue('7000')
  await expect(row(page, 'Total Δv')).toHaveText('0.256 km/s')
  await expect(row(page, 'Phase angle φ (target ahead at the first burn)')).toHaveText('8.9°')
})

test('the transfer viewer flies the manoeuvre: burns, phase angle, playing and scrubbing', async ({
  page,
}, testInfo) => {
  await signUp(page)
  // LEO (300 km) to GEO: Curtis, Example 6.1.
  await page.goto('/transfer?r1=6678&r2=42164')
  await expect(page.getByRole('heading', { name: 'Transfer viewer' })).toBeVisible()
  await expect(row(page, 'First burn Δv₁')).toHaveText('2.426 km/s')
  await expect(row(page, 'Second burn Δv₂')).toHaveText('1.467 km/s')
  await expect(row(page, 'Total Δv')).toHaveText('3.893 km/s')
  await expect(row(page, 'Transfer time (half the ellipse)')).toHaveText('5 h 16 min')
  await expect(row(page, 'Phase angle φ (target ahead at the first burn)')).toHaveText('100.7°')
  // Both burns are labelled on the diagram, and the diagram describes itself.
  await expect(page.getByTestId('transfer-burn-1')).toContainText('2.426 km/s')
  await expect(page.getByTestId('transfer-burn-2')).toContainText('1.467 km/s')
  await expect(page.getByRole('img', { name: /phase angle 100\.7°/ })).toBeVisible()

  // It starts on the first orbit, before the first burn.
  const craft = page.getByTestId('transfer-craft')
  await expect(craft).toHaveAttribute('data-leg', 'before')
  await expect(page.getByTestId('transfer-clock')).toHaveText(/^T−/)
  await expect(page.getByTestId('transfer-speed')).toHaveText('7.726 km/s')

  // Scrubbing: halfway along the ellipse, then after arrival, on the second orbit at its circular speed.
  const slider = page.getByLabel('Mission time')
  // The slider moves in whole steps of seconds; pick the step nearest to a time.
  const step = Number(await slider.getAttribute('step'))
  const scrubTo = (seconds: number) => slider.fill(String(Math.round(seconds / step) * step))
  await scrubTo(9000)
  await expect(craft).toHaveAttribute('data-leg', 'transfer')
  await expect(page.getByTestId('transfer-clock')).toHaveText(/^T\+2 h 3\d min$/)
  await page.screenshot({ path: testInfo.outputPath('transfer-viewer.png'), fullPage: true })
  await scrubTo(30000)
  await expect(craft).toHaveAttribute('data-leg', 'after')
  await expect(page.getByTestId('transfer-speed')).toHaveText('3.075 km/s')

  // Playing runs the whole mission in seconds and stops at the end.
  await scrubTo(-1000)
  await expect(craft).toHaveAttribute('data-leg', 'before')
  await page.getByRole('button', { name: 'Play' }).click()
  await expect(craft).toHaveAttribute('data-leg', 'transfer', { timeout: 10_000 })
  await expect(craft).toHaveAttribute('data-leg', 'after', { timeout: 10_000 })
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible({ timeout: 15_000 })

  // Going down instead: the faster inner orbit laps the target's way round, so only the angle left over counts.
  await page.getByRole('button', { name: 'Swap' }).click()
  await expect(page.getByLabel('First orbit radius (km)')).toHaveValue('42164')
  await expect(row(page, 'Phase angle φ (target ahead at the first burn)')).toHaveText('1.2°')
  await expect(page.getByTestId('transfer-burn-1')).toContainText('1.467 km/s')

  // Orbits below the surface, or the same twice, are explained instead of drawn.
  await page.getByLabel('Target orbit radius (km)').fill('6000')
  await expect(page.getByRole('alert')).toHaveText(/Below the surface of Earth/)
  await page.getByLabel('Target orbit radius (km)').fill('42164')
  await expect(page.getByRole('alert')).toHaveText(/./)

  // A radius in the link that is below the surface falls back to the starting transfer.
  await page.goto('/transfer?r1=100&r2=42164')
  await expect(page.getByLabel('First orbit radius (km)')).toHaveValue('6678')

  // The orbit viewer links here, and the diagram fits a phone.
  await page.goto('/orbit')
  await page.getByRole('link', { name: 'Open the transfer viewer' }).click()
  await expect(page.getByRole('heading', { name: 'Transfer viewer' })).toBeVisible()
  await page.setViewportSize({ width: 360, height: 800 })
  await expect(page.getByTestId('transfer-craft')).toBeVisible()
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
  await page.screenshot({ path: testInfo.outputPath('transfer-phone.png'), fullPage: true })
})
