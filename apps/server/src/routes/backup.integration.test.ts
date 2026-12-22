import assert from 'node:assert/strict'
import { test } from 'node:test'
import unzipper from 'unzipper'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'backup: export, preview and restore a course with its references, lectures and calculators',
  {
    skip: !testDatabaseUrl,
    timeout: 120_000,
  },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { db, schema, request, send, ok } = api
    const { and, eq, inArray } = api.orm
    const owner = await api.signup('owner')
    const viewer = await api.signup('viewer')
    const course = await api.courseWith(owner, 'Source course', [[viewer, 'viewer']])
    await ok(
      send(owner, 'POST', `/courses/${course.id}/constants`, {
        key: 'SOUND_SPEED',
        name: 'Speed of sound',
        symbol: 'c_s',
        value: 343,
        unit: 'm/s',
      }),
      201,
    )
    const lecture = await api.createPage(owner, {
      courseId: course.id,
      title: 'Orbital transfers',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Hohmann transfer' }] },
      ],
    })
    const headingId = lecture.content.content[0]?.attrs?.id
    const hub = await api.createPage(owner, {
      courseId: course.id,
      title: 'Transfers (topic hub)',
      type: 'theory',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'Hohmann transfer',
              marks: [{ type: 'link', attrs: { href: `/pages/${lecture.id}#${headingId}` } }],
            },
          ],
        },
      ],
    })
    const [slides] = await ok<{ id: string }[]>(
      api.upload(owner, course.id, [{ name: 'slides-3.txt', body: 'Lecture slides.' }], {
        lectureNumber: '3',
      }),
      201,
    )
    // The lecture is the article drafted from the slides.
    await db.update(schema.pages).set({ sourceFileId: slides?.id }).where(eq(schema.pages.id, lecture.id))
    const calculator = await api.createCalculator(owner, 'Hohmann transfer', {
      courseId: course.id,
      lectureNumber: 4,
    })
    const exam = await ok<{ problems: { id: string }[] }>(
      send(owner, 'POST', '/past-exams', {
        courseId: course.id,
        title: 'June 2025',
        takenOn: '2025-06-20',
        fileId: slides?.id,
        problems: [
          { label: '1', lectureNumber: 3, pageId: lecture.id },
          { label: '2', lectureNumber: null },
        ],
      }),
      201,
    )
    const linked = await send(owner, 'PUT', `/past-exams/problems/${exam.problems[0]?.id}/calculator`, {
      calculatorId: calculator.id,
    })
    assert.equal(linked.status, 204)

    const lastBackup = async (actor: typeof owner) =>
      (await ok<{ lastBackupAt: string | null }>(request(actor, '/backup/status'))).lastBackupAt
    assert.equal(await lastBackup(owner), null)

    await t.test('readable notes preserve local section links without recording a backup', async () => {
      const response = await request(viewer, '/backup/notes')
      assert.equal(response.status, 200)
      const zip = await unzipper.Open.buffer(Buffer.from(await response.arrayBuffer()))
      assert.equal(zip.files.length, 3)
      const first = zip.files.find((f) => f.path.endsWith('Orbital-transfers.md'))
      const second = zip.files.find((f) => f.path.endsWith('Transfers-topic-hub.md'))
      assert.ok(first && second)
      const index = (await zip.files.find((f) => f.path === 'README.md')?.buffer())?.toString()
      assert.ok(index)
      assert.ok(index.includes('## Source course'))
      assert.ok(index.includes(`[Transfers (topic hub)](<${second.path}>)`))
      assert.ok((await first.buffer()).toString().includes(`<a id="${headingId}"></a>`))
      assert.ok(
        (await second.buffer()).toString().includes(`(<${first.path.split('/').pop()}#${headingId}>)`),
      )
      assert.equal(await lastBackup(viewer), null)
    })

    const exported = await request(owner, '/backup/export')
    assert.equal(exported.status, 200)
    const archive = await exported.blob()
    const form = () => {
      const body = new FormData()
      body.set('archive', archive, 'backup.zip')
      return body
    }
    type Summary = { pages: number; files: number; constants: number; pastExams: number }

    await t.test('a preview counts what the archive holds, changing nothing', async () => {
      const preview = await ok<Summary>(request(owner, '/backup/preview', { method: 'POST', body: form() }))
      assert.deepEqual([preview.pages, preview.files, preview.constants, preview.pastExams], [2, 1, 1, 1])
      // The time is written once the download finishes, without the response waiting for it.
      let finished = await lastBackup(owner)
      for (let tries = 0; !finished && tries < 20; tries++) {
        await new Promise((resolve) => setTimeout(resolve, 100))
        finished = await lastBackup(owner)
      }
      assert.ok(finished, 'The Backup page knows when your last backup finished')
      assert.equal(await lastBackup(viewer), null)
    })

    await t.test(
      'restoring makes copies whose references, originals and calculators point at each other',
      async () => {
        const restored = await ok<Summary>(request(owner, '/backup/import', { method: 'POST', body: form() }))
        assert.deepEqual(
          [restored.pages, restored.files, restored.constants, restored.pastExams],
          [2, 1, 1, 1],
        )
        const pages = await db
          .select({ id: schema.pages.id, title: schema.pages.title })
          .from(schema.pages)
          .innerJoin(schema.courses, eq(schema.courses.id, schema.pages.courseId))
          .where(
            and(
              eq(schema.courses.createdBy, owner.id),
              inArray(schema.pages.title, ['Orbital transfers', 'Transfers (topic hub)']),
            ),
          )
        const lectureCopy = pages.find((p) => p.title === 'Orbital transfers' && p.id !== lecture.id)
        const hubCopy = pages.find((p) => p.title === 'Transfers (topic hub)' && p.id !== hub.id)
        assert.ok(lectureCopy && hubCopy)
        const references = await db
          .select()
          .from(schema.pageReferences)
          .where(eq(schema.pageReferences.sourcePageId, hubCopy.id))
        assert.deepEqual(
          references.map((r) => [r.targetPageId, r.targetNodeId]),
          [[lectureCopy.id, headingId]],
          'The copied hub references the copied lecture, not the original',
        )
        const [lectureRow] = await db
          .select({ courseId: schema.pages.courseId, sourceFileId: schema.pages.sourceFileId })
          .from(schema.pages)
          .where(eq(schema.pages.id, lectureCopy.id))
        const [copiedSlides] = await db
          .select({ id: schema.files.id })
          .from(schema.files)
          .where(
            and(eq(schema.files.courseId, lectureRow?.courseId ?? ''), eq(schema.files.name, 'slides-3.txt')),
          )
        assert.ok(copiedSlides && copiedSlides.id !== slides?.id)
        assert.equal(
          lectureRow?.sourceFileId,
          copiedSlides.id,
          'The copied article points at the copied upload',
        )
        const originals = await db
          .select({ lectureNumber: schema.files.lectureNumber })
          .from(schema.files)
          .innerJoin(schema.courses, eq(schema.courses.id, schema.files.courseId))
          .where(and(eq(schema.courses.createdBy, owner.id), eq(schema.files.name, 'slides-3.txt')))
        assert.deepEqual(
          originals.map((f) => f.lectureNumber),
          [3, 3],
          'The original and its copy both mark lecture 3, each in its own course',
        )
        const calcs = await db
          .select({ lectureNumber: schema.calculators.lectureNumber })
          .from(schema.calculators)
          .where(
            and(eq(schema.calculators.ownerId, owner.id), eq(schema.calculators.name, 'Hohmann transfer')),
          )
        assert.deepEqual(
          calcs.map((c) => c.lectureNumber),
          [4, 4],
          'A calculator keeps its lecture in the copy',
        )
        // The copied past exam points at the copied upload, page and calculator.
        type Exam = {
          title: string
          takenOn: string
          fileId: string
          problems: {
            label: string
            lectureNumber: number | null
            pageId: string
            calculator: { id: string } | null
          }[]
        }
        const [examCopy] = await ok<Exam[]>(request(owner, `/past-exams?courseId=${lectureRow?.courseId}`))
        assert.equal(examCopy?.title, 'June 2025')
        assert.equal(examCopy?.takenOn, '2025-06-20')
        assert.equal(examCopy?.fileId, copiedSlides.id)
        assert.deepEqual(
          examCopy?.problems.map((p) => [p.label, p.lectureNumber, p.pageId]),
          [
            ['1', 3, lectureCopy.id],
            ['2', null, null],
          ],
        )
        const calculatorCopy = examCopy?.problems[0]?.calculator?.id
        assert.ok(calculatorCopy && calculatorCopy !== calculator.id, 'Linked to the copied calculator')
      },
    )

    await t.test('an archive that is not a backup is refused', async () => {
      const body = new FormData()
      body.set('archive', new Blob(['not a zip']), 'backup.zip')
      assert.equal((await request(owner, '/backup/preview', { method: 'POST', body })).status, 400)
    })
  },
)
