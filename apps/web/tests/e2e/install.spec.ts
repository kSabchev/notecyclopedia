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
