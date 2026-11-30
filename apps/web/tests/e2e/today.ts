/**
 * Today as the app sees it: in a new account's time zone (DEFAULT_TIME_ZONE in @nc/shared), which is also the test
 * browser's (`timezoneId` in playwright.config.ts), not the test machine's. CI runs in UTC, so between 22:00 and
 * midnight UTC the two are different days.
 */
export const appToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Sofia' })
