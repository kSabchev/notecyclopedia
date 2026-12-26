import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/**
 * Journey audits (`pnpm --filter @nc/web audit`): the browser-test servers and synthetic data, with walkthroughs that
 * record what a student has to do rather than pass or fail. Results go to test-results/audit; not run in CI.
 */
export default defineConfig({ ...base, testDir: './tests/audit', retries: 0, timeout: 300_000 })
