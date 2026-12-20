import assert from 'node:assert/strict'
import { rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

test(
  'course packs: one course without personal data, exported by editors, imported by students as their own copy',
  { skip: !testDatabaseUrl, timeout: 120_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { request, send, ok } = api
    const { readBackupArchive } = await import('../services/backup/archive')
    const professor = await api.signup('professor')
    const viewer = await api.signup('viewer')
    const student = await api.signup('student')
    const course = await api.courseWith(professor, 'Astrodynamics', [[viewer, 'viewer']])
    const otherCourse = await api.courseWith(professor, 'Private notes')

    const [original] = await ok<{ id: string }[]>(
      api.upload(professor, course.id, [{ name: 'lecture-1.txt', body: 'Kepler slides.' }], {
        lectureNumber: '1',
      }),
      201,
    )
    const [source] = await ok<{ id: string }[]>(
      api.upload(professor, course.id, [{ name: 'textbook-ch2.txt', body: 'Chapter 2.' }]),
      201,
    )
    const [image] = await ok<{ id: string }[]>(
      api.upload(professor, course.id, [{ name: 'orbit.png', body: PNG, type: 'image/png' }]),
      201,
    )
    await ok(api.upload(professor, course.id, [{ name: 'my-scratch.txt', body: 'Not for students.' }]), 201)
    const lecture = await api.createPage(professor, {
      courseId: course.id,
      title: 'Kepler orbits',
      lectureNumber: 1,
      content: [{ type: 'image', attrs: { fileId: image?.id, caption: 'An orbit' } }],
    } as never)
    // Edited once, so it has history that a pack leaves out.
    await ok(
      send(professor, 'PUT', `/pages/${lecture.id}`, {
        title: 'Kepler orbits (revised)',
        type: 'lecture',
        lectureNumber: 1,
        tags: [],
        content: lecture.content,
        aiVisible: true,
        baseRevision: 1,
      }),
    )
    await api.createPage(professor, {
      courseId: course.id,
      title: 'Chapter 2',
      sourceFileId: source?.id,
    } as never)
    await api.createPage(professor, { courseId: otherCourse.id, title: 'Elsewhere' })
    const calculator = await api.createCalculator(professor, 'Orbit period', {
      courseId: course.id,
      lectureNumber: 1,
    })
    await api.createCalculator(professor, 'Untagged scratch')
    const exam = await ok<{ problems: { id: string }[] }>(
      send(professor, 'POST', '/past-exams', {
        courseId: course.id,
        title: 'Final 2025',
        problems: [{ label: '1', lectureNumber: 1 }],
      }),
      201,
    )
    await send(professor, 'PUT', `/past-exams/problems/${exam.problems[0]?.id}/calculator`, {
      calculatorId: calculator.id,
    })

    const status = async (actor: typeof professor) =>
      (await request(actor, `/backup/pack/${course.id}`)).status
    const download = async (actor: typeof professor, query = '') => {
      const response = await request(actor, `/backup/pack/${course.id}${query}`)
      assert.equal(response.status, 200)
      const file = path.join(os.tmpdir(), `pack-${crypto.randomUUID()}.zip`)
      const bytes = Buffer.from(await response.arrayBuffer())
      await writeFile(file, bytes)
      t.after(() => rm(file, { force: true }))
      return {
        bytes,
        name: response.headers.get('content-disposition') ?? '',
        ...(await readBackupArchive(file)),
      }
    }

    await t.test('only editors of the course export it', async () => {
      assert.equal(await status(viewer), 403)
      assert.equal(await status(student), 404)
    })

    await t.test('the pack holds the course as it is now, without anything personal', async () => {
      const pack = await download(professor)
      assert.ok(pack.data)
      assert.match(pack.name, /Astrodynamics-course-pack\.zip/)
      assert.equal(pack.data.kind, 'course-pack')
      assert.deepEqual(
        pack.data.courses.map((c) => c.name),
        ['Astrodynamics'],
      )
      assert.deepEqual(pack.data.pages.map((p) => p.title).sort(), ['Chapter 2', 'Kepler orbits (revised)'])
      const kepler = pack.data.pages.find((p) => p.title.startsWith('Kepler'))
      assert.deepEqual([kepler?.revision, kepler?.revisions.length], [1, 1], 'Only the page as it is now')
      assert.deepEqual(
        pack.data.files.map((f) => f.name).sort(),
        ['lecture-1.txt', 'orbit.png'],
        'The original and the images pages show; not the other uploads',
      )
      assert.equal(pack.data.pages.find((p) => p.title === 'Chapter 2')?.sourceFileId, null)
      assert.deepEqual(
        pack.data.calculators.map((c) => c.name),
        ['Orbit period'],
        'Only calculators of the course',
      )
      assert.equal(pack.data.pastExams[0]?.problems[0]?.calculatorId, null, 'Calculator links are personal')
      assert.equal(original && pack.data.files.some((f) => f.id === original.id), true)
    })

    await t.test('with sources, the uploads the articles were drafted from come too', async () => {
      const pack = await download(professor, '?sources=1')
      assert.ok(pack.data)
      assert.deepEqual(pack.data.files.map((f) => f.name).sort(), [
        'lecture-1.txt',
        'orbit.png',
        'textbook-ch2.txt',
      ])
      assert.equal(pack.data.pages.find((p) => p.title === 'Chapter 2')?.sourceFileId, source?.id)
    })

    await t.test('a student previews and imports it as their own course', async () => {
      const pack = await download(professor)
      const form = () => {
        const body = new FormData()
        body.set('archive', new Blob([new Uint8Array(pack.bytes)]), 'pack.zip')
        return body
      }
      const preview = await ok<{ kind: string; courseNames: string[]; pages: number; files: number }>(
        request(student, '/backup/preview', { method: 'POST', body: form() }),
      )
      assert.deepEqual(
        [preview.kind, preview.courseNames, preview.pages, preview.files],
        ['course-pack', ['Astrodynamics'], 2, 2],
      )
      await ok(request(student, '/backup/import', { method: 'POST', body: form() }))
      const courses = await ok<{ id: string; name: string; role: string }[]>(request(student, '/courses'))
      const mine = courses.find((c) => c.name === 'Astrodynamics')
      assert.equal(mine?.role, 'owner', 'Their own copy')
      assert.notEqual(mine?.id, course.id)
      const exams = await ok<{ title: string }[]>(request(student, `/past-exams?courseId=${mine?.id}`))
      assert.deepEqual(
        exams.map((e) => e.title),
        ['Final 2025'],
      )
      const calculators = await ok<{ name: string; courseId: string }[]>(request(student, '/calculators'))
      assert.deepEqual(
        calculators.map((c) => [c.name, c.courseId]),
        [['Orbit period', mine?.id]],
        'The course calculators become theirs',
      )
      // The professor's own backup is unchanged by any of this.
      assert.equal((await request(professor, '/backup/status')).status, 200)
    })
  },
)
