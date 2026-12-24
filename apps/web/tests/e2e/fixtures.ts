import { type Page, test as base, expect } from '@playwright/test'

export { expect }

/**
 * Waits until the screen says it is complete: its code has loaded and its first requests are done (`data-ready` on the
 * main area, see `useReadyScreen`). `route` is the route as the router names it, e.g. `/study/$planId`; give it after a
 * click that opens another screen, so the wait is not met by the screen that is still there.
 */
export async function screenReady(page: Page, route?: string) {
  await expect(page.locator(route ? `main[data-ready="${route}"]` : 'main[data-ready]')).toBeAttached({
    timeout: 20_000,
  })
}

/**
 * The browser tests' own `test`: `page.goto` also waits for the screen to be ready, so no test acts on one that is
 * still loading. For a test of the loading itself, or of a screen outside the app's layout, give a `waitUntil` of your
 * own; sign-in has no such area and is not waited for.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    const goto = page.goto.bind(page)
    page.goto = async (url, options) => {
      const response = await goto(url, options)
      if (!options?.waitUntil && !new URL(page.url()).pathname.startsWith('/login'))
        await screenReady(page)
      return response
    }
    await use(page)
  },
})
