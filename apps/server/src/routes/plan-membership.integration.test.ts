import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ExamPlan } from '@nc/shared'
import { startTestApi } from '../testing/api'
import { testDatabaseUrl } from '../testing/database'

test(
  'course operations on retained plans require current membership',
  { skip: !testDatabaseUrl },
  async (t) => {
    if (!testDatabaseUrl) return
    const api = await startTestApi(t, testDatabaseUrl)
    const { request, send, ok } = api
    const owner = await api.signup('owner')
    const student = await api.signup('student')
    const { id: courseId } = await api.courseWith(owner, 'Mechanics', [[student, 'viewer']])
    const page = await api.createPage(owner, { courseId, title: 'Forces' })
    const { plan } = await ok<{ plan: ExamPlan }>(
      send(student, 'POST', '/study/plans/import', {
        courseId,
        plan: {
          format: 'notecyclopedia-exam-plan',
          version: 1,
          title: 'Revision',
          examDate: '2027-01-21',
          studyWeekdays: [1],
          days: [
            {
              date: '2027-01-18',
              items: [{ focus: 'Review forces', page: { id: page.id, title: 'Forces' } }],
            },
          ],
        },
      }),
      201,
    )
    const base = `/study/plans/${plan.id}`
    const share = () => send(student, 'POST', `${base}/share`, { userId: owner.id })
    const minutes = () => request(student, `${base}/minutes`)
    const inbox = () => ok<{ id: string }[]>(request(owner, '/study/shares'))
    const estimates = await ok<Record<string, number>>(minutes())
    assert.ok(Number(estimates[page.id]) > 0)

    const removed = await request(owner, `/courses/${courseId}/members/${student.id}`, { method: 'DELETE' })
    assert.equal(removed.status, 204)
    await t.test('removed sender cannot create a pending copy', async () => {
      const response = await share()
      assert.deepEqual([response.status, await inbox()], [404, []])
    })
    await t.test('removed member cannot read course page estimates', async () => {
      assert.equal((await minutes()).status, 404)
    })
    await t.test('personal export omits the live course name after removal', async () => {
      const file = await ok<{ title: string; courseName?: string }>(request(student, `${base}/export`))
      assert.equal(file.title, plan.title)
      assert.equal(file.courseName, undefined)
    })
    await t.test('personal edits preserve saved links without resolving new course pages', async () => {
      const newPage = await api.createPage(owner, { courseId, title: 'New lecture' })
      const day = plan.days[0]
      const item = day?.items[0]
      assert.ok(day && item)
      const extra = { ...item, id: crypto.randomUUID(), pageId: newPage.id, pageTitle: null }
      const saved = await ok<ExamPlan>(
        send(student, 'PUT', base, {
          title: 'Edited',
          examDate: plan.examDate,
          days: [{ ...day, items: [item, extra] }],
        }),
      )
      assert.equal(saved.title, 'Edited')
      assert.deepEqual(
        saved.days[0]?.items.map((i) => [i.pageId, i.pageTitle]),
        [
          [page.id, 'Forces'],
          [null, null],
        ],
      )
    })
    await t.test('rejoining restores access to the same plan', async () => {
      await api.addMember(owner, courseId, student, 'viewer')
      const restored = await ok<Record<string, number>>(minutes())
      assert.equal(restored[page.id], estimates[page.id])
      const copy = await ok<{ id: string }>(share(), 201)
      assert.deepEqual(
        (await inbox()).map((item) => item.id),
        [copy.id],
      )
    })
  },
)
