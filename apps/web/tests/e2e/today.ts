/**
 * Today as the app sees it for a new account: in its time zone (DEFAULT_TIME_ZONE in @nc/shared), not the test
 * machine's. CI runs in UTC, so between 22:00 and midnight UTC the two are different days.
 */
export const appToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Sofia' })
