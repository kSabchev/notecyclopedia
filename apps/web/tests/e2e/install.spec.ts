import { readFileSync } from 'node:fs'
import { type Server, createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
// Offline and stand-in pages have no app screen to wait for, so not the app's own `test`.
import { expect, test } from '@playwright/test'

test('offline launch preserves the requested page and leaves API traffic alone', async ({
  page,
  context,
}) => {
  await page.goto('/login')
  // Production registers this worker on startup. Register explicitly on the Vite test server.
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('/offline.js')
    await navigator.serviceWorker.ready
  })
  await page.goto('about:blank')
  await page.setViewportSize({ width: 360, height: 800 })
  await context.setOffline(true)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible()
  await page.screenshot({ path: test.info().outputPath('offline-launch.png') })
  // The old document has the same heading. Verify that Retry actually reloads it.
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Try again' }).click()])
  await expect(page.getByRole('heading', { name: 'Connection unavailable' })).toBeVisible()
  await page.evaluate(() => localStorage.setItem('nc.lang', 'bg'))
  // Launch the bookmark independently so a pending Home retry cannot replace its URL.
  await page.close()
  const bookmark = await context.newPage()
  await bookmark.setViewportSize({ width: 360, height: 800 })
  await bookmark.goto('/pages/sample#equation')
  await expect(bookmark.getByRole('heading', { name: 'Няма връзка' })).toBeVisible()
  await expect(bookmark).toHaveURL(/\/pages\/sample#equation$/)
  expect(await bookmark.evaluate(() => caches.keys())).toEqual([])
  await bookmark.screenshot({ path: test.info().outputPath('offline-bg.png') })
  await context.setOffline(false)
  await expect(bookmark).toHaveURL(/\/login$/)
  const response = await bookmark.goto('/api/health')
  expect(response?.headers()['content-type']).toContain('application/json')
})

// The device stays online and only the server goes away, so the browser sends no `online` event to react to.
test('the offline page opens the live page once the server answers again', async ({ page }) => {
  const worker = readFileSync(new URL('../../public/offline.js', import.meta.url))
  let server: Server
  const start = (port: number) =>
    new Promise<number>((resolve) => {
      server = createServer((req, res) => {
        const script = req.url === '/offline.js'
        res.setHeader('Content-Type', script ? 'text/javascript' : 'text/html')
        res.end(script ? worker : '<h1>Live page</h1>')
      }).listen(port, '127.0.0.1', () => resolve((server.address() as AddressInfo).port))
    })
  const stop = () =>
    new Promise((resolve) => {
      server.close(resolve)
      server.closeAllConnections()
    })
  const port = await start(0)
  try {
    await page.goto(`http://127.0.0.1:${port}/`)
    await page.evaluate(async () => {
      await navigator.serviceWorker.register('/offline.js')
      await navigator.serviceWorker.ready
    })
    await stop()
    await page.goto(`http://127.0.0.1:${port}/pages/sample`)
    const offline = page.getByRole('heading', { name: 'Connection unavailable' })
    await expect(offline).toBeVisible()
    expect(await page.evaluate(() => navigator.onLine)).toBe(true)
    // Checking for the server leaves the page alone, so an offline copy can be read meanwhile.
    await page.evaluate(() => document.body.setAttribute('data-kept', ''))
    await page.waitForTimeout(1500)
    await expect(page.locator('body[data-kept]')).toBeVisible()
    await expect(offline).toBeVisible()
    await start(port)
    await expect(page.getByRole('heading', { name: 'Live page' })).toBeVisible()
    await expect(page).toHaveURL(/\/pages\/sample$/)
  } finally {
    await stop()
  }
})

test('installation uses a fixed home URL and decodable launcher icons', async ({ page }) => {
  await page.goto('/login')
  const manifest = await page.locator('link[rel="manifest"]').evaluate(async (link: HTMLLinkElement) => {
    const response = await fetch(link.href)
    return response.json()
  })
  expect(manifest).toMatchObject({
    id: '/',
    name: 'Notecyclopedia',
    start_url: '/',
    scope: '/',
    display: 'standalone',
  })
  expect(manifest.icons).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192', type: 'image/png' }),
      expect.objectContaining({ sizes: '512x512', type: 'image/png' }),
      expect.objectContaining({ purpose: 'maskable' }),
    ]),
  )
  const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
  for (const { src, sizes } of [...manifest.icons, { src: apple, sizes: '180x180' }]) {
    expect(src).toMatch(/^\/[^/]/)
    const dimensions = await page.evaluate(async (url: string) => {
      const icon = new Image()
      icon.src = url
      await icon.decode()
      return `${icon.naturalWidth}x${icon.naturalHeight}`
    }, src)
    expect(dimensions).toBe(sizes)
  }
})
