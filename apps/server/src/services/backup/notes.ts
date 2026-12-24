import path from 'node:path'
import { imageFileIds, markdownLabel, pageMarkdown } from '@nc/doc'
import { fileSlug } from '@nc/format'
import { and, asc, eq, inArray } from 'drizzle-orm'
import { db, schema } from '../../db'
import { env } from '../../env'
import { HttpError } from '../../http'
import { checkStoredFiles } from './export'
import { MAX_FILE_SIZE, MAX_MANIFEST_SIZE, MAX_TOTAL_SIZE } from './format'

const formats = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/gif', 'gif'],
  ['image/webp', 'webp'],
])
const numbered = (index: number, name: string) =>
  `${String(index + 1).padStart(3, '0')}-${fileSlug(name, 'notes', 48)}`

/** Readable copies only. Never include revisions, personal records or arbitrary attachments. */
export async function collectNotes(userId: string, locale: 'en' | 'bg') {
  const { courseMembers: m, courses: c, pages: p, files: f } = schema
  const pages = await db
    .select({ id: p.id, title: p.title, content: p.content, courseId: c.id, course: c.name })
    .from(m)
    .innerJoin(c, eq(m.courseId, c.id))
    .innerJoin(p, eq(p.courseId, c.id))
    .where(eq(m.userId, userId))
    .orderBy(asc(m.sortOrder), asc(c.name), asc(c.id), asc(p.sortOrder), asc(p.id))
    .limit(20001)
  const tooLarge = () => new HttpError(413, 'Your notes exceed the supported export limits')
  if (pages.length > 20000) throw tooLarge()
  const folders = new Map<string, string>()
  const paths = new Map<string, string>()
  const wanted = new Map<string, Set<string>>()
  for (const [i, page] of pages.entries()) {
    if (!folders.has(page.courseId)) folders.set(page.courseId, numbered(folders.size, page.course))
    paths.set(page.id, `${folders.get(page.courseId)}/${numbered(i, page.title)}.md`)
    for (const id of imageFileIds(page.content)) {
      if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) continue
      const courses = wanted.get(id) ?? new Set<string>()
      courses.add(page.courseId)
      wanted.set(id, courses)
    }
  }
  if (wanted.size > 20000) throw tooLarge()
  const files = wanted.size
    ? await db
        .select({
          id: f.id,
          name: f.name,
          courseId: f.courseId,
          mime: f.mime,
          size: f.size,
          storageKey: f.storageKey,
        })
        .from(f)
        .innerJoin(m, eq(m.courseId, f.courseId))
        .where(and(eq(m.userId, userId), inArray(f.id, [...wanted.keys()])))
    : []
  const images = files.flatMap((file) => {
    const ext = formats.get(file.mime)
    return ext && wanted.get(file.id)?.has(file.courseId)
      ? [{ ...file, entry: `images/${file.id}.${ext}` }]
      : []
  })
  const byId = new Map(images.map((file) => [file.id, file]))
  const documents = new Map<string, string>()
  const index = [locale === 'bg' ? '# Моите записки' : '# My notes', '']
  let bytes = 0
  let courseId: string | undefined
  for (const page of pages) {
    const name = paths.get(page.id)!
    const relative = (target: string) => path.posix.relative(path.posix.dirname(name), target)
    const text = pageMarkdown(page, {
      origin: env.webOrigin,
      localPage: (id) => {
        const target = paths.get(id)
        return target ? relative(target) : undefined
      },
      imagePath: (id) => {
        const file = byId.get(id)
        return file?.courseId === page.courseId ? relative(file.entry) : undefined
      },
      note: locale === 'bg' ? 'Моя бележка' : 'My note',
      interactive: locale === 'bg' ? 'Отвори в Notecyclopedia' : 'Open in Notecyclopedia',
    })
    bytes += Buffer.byteLength(text)
    if (bytes > MAX_MANIFEST_SIZE) throw tooLarge()
    documents.set(name, text)
    if (courseId !== page.courseId) {
      courseId = page.courseId
      index.push('', `## ${markdownLabel(page.course)}`, '')
    }
    index.push(`- [${markdownLabel(page.title)}](<${name}>)`)
  }
  if (!pages.length) index.push(locale === 'bg' ? 'Няма запазени страници.' : 'No saved pages.')
  const readme = `${index.join('\n')}\n`
  documents.set('README.md', readme)
  bytes += Buffer.byteLength(readme)
  if (
    bytes > MAX_MANIFEST_SIZE ||
    images.some((file) => file.size > MAX_FILE_SIZE) ||
    images.reduce((total, file) => total + file.size, bytes) > MAX_TOTAL_SIZE
  )
    throw tooLarge()
  await checkStoredFiles(images)
  return { documents, images }
}
