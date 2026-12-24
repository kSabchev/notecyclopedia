import type { CalculatorSpec } from '@nc/calc'
import type { DocJSON } from '@nc/doc'
import { docToText } from '@nc/shared'
import { eq } from 'drizzle-orm'
import { db, pool, schema } from '../src/db'
import { reindexPage } from '../src/services/indexing'
import { preparePageContent, syncPageContent } from '../src/services/page-content'
import { migrateTestDatabase } from '../src/testing/database'
import { CIRCULAR_SPEED_CALCULATOR, HOHMANN_PAGE, KEPLER_PAGE } from './fixtures'

/** A student with one course: two lectures, indexed as the app does it, and a calculator. In the test database. */
export interface SeededCourse {
  userId: string
  courseId: string
  pages: { id: string; title: string }[]
  calculator: { id: string; spec: CalculatorSpec }
}

export async function withCourse<T>(
  use: (course: SeededCourse) => Promise<T>,
  lectures = [KEPLER_PAGE, HOHMANN_PAGE],
): Promise<T> {
  await migrateTestDatabase()
  const userId = `eval-${crypto.randomUUID()}`
  await db.insert(schema.user).values({ id: userId, name: 'Eval', email: `${userId}@example.test` })
  try {
    const [course] = await db
      .insert(schema.courses)
      .values({ name: 'Astrodynamics', createdBy: userId })
      .returning({ id: schema.courses.id })
    if (!course) throw new Error('The course was not made')
    await db.insert(schema.courseMembers).values({ courseId: course.id, userId, role: 'owner' })
    const pages: SeededCourse['pages'] = []
    for (const [i, source] of lectures.entries()) {
      const content = preparePageContent(source.content as DocJSON)
      const page = await db.transaction(async (tx) => {
        const [row] = await tx
          .insert(schema.pages)
          .values({
            courseId: course.id,
            title: source.title,
            type: 'lecture',
            lectureNumber: source.lectureNumber,
            sortOrder: i,
            content,
            contentText: docToText(content),
            createdBy: userId,
            updatedBy: userId,
          })
          .returning()
        if (!row) throw new Error('The page was not made')
        await syncPageContent(tx, row, content)
        return row
      })
      await reindexPage(page.id)
      pages.push({ id: page.id, title: page.title })
    }
    const [calculator] = await db
      .insert(schema.calculators)
      .values({
        ownerId: userId,
        courseId: course.id,
        name: CIRCULAR_SPEED_CALCULATOR.name,
        spec: CIRCULAR_SPEED_CALCULATOR,
      })
      .returning({ id: schema.calculators.id, spec: schema.calculators.spec })
    if (!calculator) throw new Error('The calculator was not made')
    return await use({ userId, courseId: course.id, pages, calculator })
  } finally {
    await db.delete(schema.courses).where(eq(schema.courses.createdBy, userId))
    await db.delete(schema.calculators).where(eq(schema.calculators.ownerId, userId))
    await db.delete(schema.user).where(eq(schema.user.id, userId))
  }
}

export const closeDatabase = () => pool.end()
