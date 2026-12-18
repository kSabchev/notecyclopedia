import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

type Exam = {
  id: string
  title: string
  takenOn: string | null
  fileId: string | null
  fileName: string | null
  problems: {
    id: string
    label: string
    lectureNumber: number | null
    pageId: string | null
    pageTitle: string | null
    calculator: { id: string; name: string } | null
  }[]
}

test(
  'past exams: kept by editors, read by members, problems tagged by lecture, calculators linked per student',
  { skip: !testDatabaseUrl, timeout: 120_000 },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const student = await api.signup('student')
    const outsider = await api.signup('outsider')
    const course = await api.courseWith(owner, 'Astrodynamics', [[student, 'viewer']])
    const other = await api.courseWith(outsider, 'Elsewhere')
    const problemPage = await api.createPage(owner, {
      courseId: course.id,
      title: 'Hohmann example',
      type: 'seminar',
    })
    const elsewherePage = await api.createPage(outsider, { courseId: other.id, title: 'Not here' })
    const [paper] = await ok<{ id: string }[]>(
      api.upload(owner, course.id, [{ name: 'exam-2025.txt', body: '1. Find the transfer time.' }]),
      201,
    )
    const [otherPaper] = await ok<{ id: string }[]>(
      api.upload(outsider, other.id, [{ name: 'other.txt', body: 'Other.' }]),
      201,
    )
    const ownCalculator = await api.createCalculator(student, 'Transfer time', { courseId: course.id })
    const ownersCalculator = await api.createCalculator(owner, 'Owner calculator')

    let exam: Exam
    await t.test('an editor adds an exam with its upload and problems', async () => {
      exam = await ok<Exam>(
        send(owner, 'POST', '/past-exams', {
          courseId: course.id,
          title: 'Final, June 2025',
          takenOn: '2025-06-20',
          fileId: paper?.id,
          problems: [
            { label: '1', lectureNumber: 3, pageId: problemPage.id },
            { label: '2a', lectureNumber: 3 },
            { label: '2b', lectureNumber: null },
          ],
        }),
        201,
      )
      assert.equal(exam.fileName, 'exam-2025.txt')
      assert.deepEqual(
        exam.problems.map((p) => [p.label, p.lectureNumber, p.pageTitle]),
        [
          ['1', 3, 'Hohmann example'],
          ['2a', 3, null],
          ['2b', null, null],
        ],
      )
    })

    await t.test('the upload and pages must be of the course; dates and labels are checked', async () => {
      const bad = (body: Record<string, unknown>) =>
        send(owner, 'POST', '/past-exams', { courseId: course.id, title: 'Bad', ...body })
      assert.equal((await bad({ fileId: otherPaper?.id })).status, 400)
      assert.equal(
        (await bad({ problems: [{ label: '1', lectureNumber: 1, pageId: elsewherePage.id }] })).status,
        400,
      )
      assert.equal((await bad({ takenOn: '2025-02-30' })).status, 400)
      assert.equal((await bad({ problems: [{ label: '', lectureNumber: 1 }] })).status, 400)
    })

    await t.test('members read; only editors change; outsiders see nothing', async () => {
      const listed = await ok<Exam[]>(request(student, `/past-exams?courseId=${course.id}`))
      assert.deepEqual(
        listed.map((e) => e.title),
        ['Final, June 2025'],
      )
      assert.equal(
        (await send(student, 'POST', '/past-exams', { courseId: course.id, title: 'Mine' })).status,
        403,
      )
      assert.equal((await send(student, 'PUT', `/past-exams/${exam.id}`, { title: 'Renamed' })).status, 403)
      assert.equal((await send(student, 'DELETE', `/past-exams/${exam.id}`)).status, 403)
      assert.equal((await request(outsider, `/past-exams/${exam.id}`)).status, 404)
      assert.equal((await request(outsider, `/past-exams?courseId=${course.id}`)).status, 404)
    })

    await t.test('each student links their own calculator to a problem', async () => {
      const first = exam.problems[0]?.id
      const link = (actor: typeof owner, calculatorId: string | null) =>
        send(actor, 'PUT', `/past-exams/problems/${first}/calculator`, { calculatorId })
      assert.equal((await link(student, ownersCalculator.id)).status, 400, "Not someone else's calculator")
      assert.equal((await link(outsider, null)).status, 404)
      assert.equal((await link(student, ownCalculator.id)).status, 204)
      const mine = await ok<Exam>(request(student, `/past-exams/${exam.id}`))
      assert.deepEqual(mine.problems[0]?.calculator, { id: ownCalculator.id, name: 'Transfer time' })
      const owners = await ok<Exam>(request(owner, `/past-exams/${exam.id}`))
      assert.equal(owners.problems[0]?.calculator, null, 'Calculators are personal')
    })

    await t.test(
      'saving keeps problems by id (and their calculators), adds new ones, drops the rest',
      async () => {
        const [one, , twoB] = exam.problems
        const saved = await ok<Exam>(
          send(owner, 'PUT', `/past-exams/${exam.id}`, {
            title: 'Final, June 2025 (resit)',
            takenOn: null,
            fileId: null,
            problems: [
              { id: twoB?.id, label: '2', lectureNumber: 5 },
              { id: one?.id, label: '1', lectureNumber: 4, pageId: problemPage.id },
              { label: '3', lectureNumber: 4 },
            ],
          }),
        )
        assert.equal(saved.title, 'Final, June 2025 (resit)')
        assert.equal(saved.fileId, null)
        assert.deepEqual(
          saved.problems.map((p) => [p.label, p.lectureNumber]),
          [
            ['2', 5],
            ['1', 4],
            ['3', 4],
          ],
        )
        assert.equal(saved.problems[0]?.id, twoB?.id)
        assert.equal(saved.problems[1]?.id, one?.id)
        const mine = await ok<Exam>(request(student, `/past-exams/${exam.id}`))
        assert.equal(
          mine.problems[1]?.calculator?.id,
          ownCalculator.id,
          'The kept problem keeps its calculator',
        )
      },
    )

    await t.test('a plan learns how much past exams drew on each page’s lecture', async () => {
      const { planPages, withStudySignals } = await import('../services/study/exam-plan')
      await api.createPage(owner, { courseId: course.id, title: 'Lecture 4', lectureNumber: 4 } as never)
      const pages = await withStudySignals(student.id, await planPages(course.id), '2026-12-01')
      const of = (title: string) => pages.find((p) => p.title === title)?.pastExams
      assert.deepEqual(of('Lecture 4'), { problems: 2, exams: 1 })
      assert.equal(of('Hohmann example'), undefined, 'No lecture, so nothing to say')
    })

    await t.test('an editor deletes an exam', async () => {
      assert.equal((await send(owner, 'DELETE', `/past-exams/${exam.id}`)).status, 204)
      assert.deepEqual(await ok<Exam[]>(request(owner, `/past-exams?courseId=${course.id}`)), [])
    })
  },
)
