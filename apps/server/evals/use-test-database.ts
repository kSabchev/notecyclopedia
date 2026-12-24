import { testDatabaseUrl } from '../src/testing/database'

/**
 * Imported before anything that opens a database: some evals need a seeded course, and only the test database may
 * hold it. Without one, the address points nowhere, so an eval can never touch the notes in DATABASE_URL.
 */
export const hasTestDatabase = !!testDatabaseUrl && new URL(testDatabaseUrl).pathname.endsWith('_test')

process.env.DATABASE_URL = hasTestDatabase
  ? testDatabaseUrl
  : 'postgres://none:none@127.0.0.1:1/set_NC_TEST_DATABASE_URL_test'
