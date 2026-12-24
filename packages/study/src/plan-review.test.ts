import { describe, expect, it } from 'vitest'
import { type ScopePage, applyPlanChanges, planChanges, planCoverage } from './plan-review'
import type { ExamPlanDay, ExamPlanItem } from './types'

const page = (id: string, lectureNumber: number | null): ScopePage => ({
  id,
  title: `Page ${id}`,
  lectureNumber,
})
const item = (id: string, over: Partial<ExamPlanItem> = {}): ExamPlanItem => ({
  id,
  pageId: null,
  pageTitle: null,
  focus: id,
  done: false,
  ...over,
})
const scope = [page('a', 1), page('b', 1), page('c', 2), page('d', 3), page('x', null)]
const days: ExamPlanDay[] = [
  {
    date: '2026-12-22',
    items: [item('late', { pageId: 'a' }), item('finished', { pageId: 'c', done: true })],
  },
  { date: '2026-12-24', items: [item('today', { pageId: 'b' })] },
]
const base = {
  days,
  scope,
  signals: [],
  pageMinutes: { a: 30, b: 40, c: 20, d: 50, x: 90 },
  budget: 60,
  today: '2026-12-24',
  // Study days left: the 24th, 25th and 26th.
  examDate: '2026-12-27',
  weekdays: [0, 1, 2, 3, 4, 5, 6],
}
const signal = (lectureNumber: number, over = {}) => ({
  lectureNumber,
  recurring: 0,
  mockMissed: 0,
  practiceWrong: 0,
  ...over,
})

describe('planCoverage', () => {
  it('says which lectures are done, planned or missing, with the pages no task opens', () => {
    expect(planCoverage(days, scope)).toEqual([
      { lectureNumber: 1, state: 'planned', tasks: 2, done: 0, missing: [] },
      { lectureNumber: 2, state: 'done', tasks: 1, done: 1, missing: [] },
      { lectureNumber: 3, state: 'gap', tasks: 0, done: 0, missing: [page('d', 3)] },
      { lectureNumber: null, state: 'gap', tasks: 0, done: 0, missing: [page('x', null)] },
    ])
  })

  it('counts a task about the whole lecture for all of its pages', () => {
    const whole = [{ date: '2026-12-25', items: [item('l1', { lectureNumber: 1 })] }]
    expect(planCoverage(whole, scope)[0]).toMatchObject({ state: 'planned', missing: [] })
  })
})

describe('planChanges', () => {
  it('moves late tasks first and puts each change on a day with time for it', () => {
    const changes = planChanges({ ...base, signals: [signal(2, { recurring: 3, mockMissed: 1 })] })
    expect(changes.map((c) => [c.id, c.kind, c.count, c.minutes, c.from, c.to])).toEqual([
      // The 24th has 20 minutes left; the 25th and 26th have 60.
      ['late', 'overdue', 0, 30, '2026-12-22', '2026-12-25'],
      ['recurring:2', 'recurring', 3, 30, null, '2026-12-26'],
      // 50 minutes no longer fit anywhere, and 90 never did.
      ['gap:d', 'gap', 0, 50, null, null],
      ['gap:x', 'gap', 0, 90, null, null],
    ])
    // Left out, the first two free their time.
    const fewer = planChanges({ ...base, skip: new Set(['late']) })
    expect(fewer.find((c) => c.id === 'late')?.to).toBeNull()
    expect(fewer.find((c) => c.id === 'gap:d')?.to).toBe('2026-12-25')
  })

  it('never plans past the minutes a day, on a rest day, or on the exam day', () => {
    const many = Array.from({ length: 12 }, (_, i) => page(`p${i}`, i + 1))
    const changes = planChanges({ ...base, days: [], scope: many, pageMinutes: {}, weekdays: [4, 6] })
    const load = new Map<string, number>()
    for (const c of changes) if (c.to) load.set(c.to, (load.get(c.to) ?? 0) + c.minutes)
    // Thursday the 24th and Saturday the 26th, 60 minutes each.
    expect([...load.entries()].sort()).toEqual([
      ['2026-12-24', 60],
      ['2026-12-26', 60],
    ])
    expect(changes.filter((c) => c.to === null)).toHaveLength(8)
    expect(planChanges({ ...base, today: '2026-12-27' }).every((c) => c.to === null)).toBe(true)
  })

  it('asks for one practice task a lecture, for its strongest reason, and only when none is planned', () => {
    const signals = [
      signal(1, { mockMissed: 2, practiceWrong: 4 }),
      signal(2, { practiceWrong: 2 }),
      signal(3),
      // Not part of this exam.
      signal(9, { recurring: 5 }),
    ]
    const kinds = (d: ExamPlanDay[]) =>
      planChanges({ ...base, days: d, signals })
        .filter((c) => c.kind !== 'gap' && c.kind !== 'overdue')
        .map((c) => c.id)
    expect(kinds(days)).toEqual(['mock:1', 'practice:2'])
    const planned = { date: '2026-12-25', items: [item('p', { lectureNumber: 1 })] }
    expect(kinds([...days, planned])).toEqual(['practice:2'])
    // Done and still going wrong: worth another.
    planned.items[0] = item('p', { lectureNumber: 1, done: true })
    expect(kinds([...days, planned])).toEqual(['mock:1', 'practice:2'])
  })
})

describe('applyPlanChanges', () => {
  it('moves and adds the chosen changes and keeps everything else, finished tasks above all', () => {
    const changes = planChanges({ ...base, signals: [signal(2, { recurring: 3 })] })
    let n = 0
    const next = applyPlanChanges(
      days,
      changes,
      (c) => `Practise ${c.lectureNumber}`,
      () => `new${++n}`,
    )
    expect(next).toEqual([
      { date: '2026-12-22', items: [item('finished', { pageId: 'c', done: true })] },
      { date: '2026-12-24', items: [item('today', { pageId: 'b' })] },
      { date: '2026-12-25', items: [item('late', { pageId: 'a' })] },
      { date: '2026-12-26', items: [item('new1', { focus: 'Practise 2', lectureNumber: 2 })] },
    ])
    // The plan given is not changed, and once applied the same changes are not offered again.
    expect(days[0]?.items).toHaveLength(2)
    const after = planChanges({ ...base, days: next, signals: [signal(2, { recurring: 3 })] })
    expect(after.map((c) => c.id)).toEqual(['gap:d', 'gap:x'])
  })
})
