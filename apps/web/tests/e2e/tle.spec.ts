import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'

// The ISS, as in Wikipedia's "Two-line element set" article.
const ISS = [
  'ISS (ZARYA)',
  '1 25544U 98067A   08264.51782528 -.00002182  00000-0 -11606-4 0  2927',
  '2 25544  51.6416 247.4627 0006703 130.5360 325.0288 15.72125391563537',
]

async function signUp(page: Page) {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()
  await page.getByLabel('Name').fill('TLE test user')
  await page.getByLabel('Email').fill(`tle-${crypto.randomUUID()}@example.test`)
  await page.getByLabel('Password').fill('browser-test-password')
  await page.getByRole('button', { name: 'Create account', exact: true }).last().click()
  await expect(page).toHaveURL('/')
}

test('paste a TLE into the orbit viewer: the satellite, its epoch, and its ground track from then', async ({
  page,
}, testInfo) => {
  await signUp(page)
  await page.goto('/orbit')
  await page.getByText('Paste a TLE').click()
  const box = page.getByLabel('Two-line element set')

  // A changed digit fails the checksum, and the error says which line.
  await box.fill([ISS[0], ISS[1], (ISS[2] as string).replace('51.6416', '51.6417')].join('\n'))
  await page.getByRole('button', { name: 'Show orbit' }).click()
  await expect(page.getByRole('alert')).toHaveText(/^Line 2 fails its checksum/)

  await box.fill(ISS.join('\n'))
  await page.getByRole('button', { name: 'Show orbit' }).click()
  await expect(page).toHaveURL(/name=ISS\+%28ZARYA%29/)
  await expect(page.getByText('ISS (ZARYA)', { exact: true })).toBeVisible()
  await expect(page.getByTestId('tle-epoch')).toHaveText(
    /^Elements of 2008-09-20 12:25:40 UTC · \d+ days old$/,
  )
  await expect(page.getByRole('spinbutton', { name: /Inclination/ })).toHaveValue('51.6416')
  await expect(page.getByRole('spinbutton', { name: /Eccentricity/ })).toHaveValue('0.0006703')
  // About 350 km up, once every 92 minutes.
  await expect(page.getByText('1 h 31 min')).toBeVisible()
  // The ground track is on, starting at the epoch.
  await expect(page.getByLabel('Ground track')).toBeChecked()
  await expect(page.getByLabel('Start (UTC)')).toHaveValue('2008-09-20T12:25:40')
  await page.screenshot({ path: testInfo.outputPath('tle-iss.png'), fullPage: true })

  // The address keeps it: reloading shows the same satellite.
  await page.reload()
  await expect(page.getByText('ISS (ZARYA)', { exact: true })).toBeVisible()
  await expect(page.getByLabel('Start (UTC)')).toHaveValue('2008-09-20T12:25:40')
})

test('the tutor shows a Hohmann transfer with its answer, with a link to the transfer viewer', async ({
  page,
}) => {
  await signUp(page)
  // Claude is not called in tests: the chat stream is answered here, the rest of the app is real.
  await page.route('**/api/ai/status', (route) => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/ai/chat', (route) =>
    route.fulfill({
      headers: { 'content-type': 'text/event-stream' },
      body: [
        { type: 'thread', threadId: crypto.randomUUID() },
        { type: 'text', text: 'From LEO to GEO takes Δv = 3.893 km/s.' },
        { type: 'widget', widget: { kind: 'transfer', body: 'earth', r1: 6678, r2: 42164 } },
        { type: 'done', messageId: crypto.randomUUID() },
      ]
        .map((e) => `data: ${JSON.stringify(e)}\n\n`)
        .join(''),
    }),
  )
  await page.goto('/ai?mode=ask&q=How%20do%20I%20get%20from%20LEO%20to%20GEO%3F')
  await expect(page.getByText('From LEO to GEO takes Δv = 3.893 km/s.')).toBeVisible()
  await expect(page.getByTestId('transfer-burn-1')).toContainText('2.426 km/s')
  await page.getByRole('link', { name: 'Open the transfer viewer' }).click()
  await expect(page.getByRole('heading', { name: 'Transfer viewer' })).toBeVisible()
  await expect(page).toHaveURL(/\/transfer\?body=earth&r1=6678&r2=42164/)
})
