import { studyDates } from './study-plan'
import type { ExamPlanDay, ExamPlanItem } from './types'

/**
 * Keeping a revision plan honest, in code (no AI): which of the exam's lectures it covers, and changes worth making,
 * each placed on a day that has time for it. Nothing is changed here; the student picks what to apply.
 */

/** A task without a page (a practice run, a mock exam) is counted as this long. */
export const FREE_TASK_MINUTES = 30

/** About how long a task takes: its page's minutes, or `FREE_TASK_MINUTES` without one. */
export const taskMinutes = (
  item: { pageId: string | null },
  pageMinutes: Record<string, number> | undefined,
) => (item.pageId && pageMinutes?.[item.pageId]) || FREE_TASK_MINUTES

/** A page of the exam's scope. */
export interface ScopePage {
  id: string
  title: string
  lectureNumber: number | null
}

/** How a lecture stands in the plan: `gap` has no task at all; `missing` lists its pages no task opens. */
export interface LectureCoverage {
  /** Null for pages without a lecture number. */
  lectureNumber: number | null
  state: 'done' | 'planned' | 'gap'
  tasks: number
  done: number
  missing: ScopePage[]
}

/** The lecture a task is about: set on it, else its page's. */
const lectureOf = (item: ExamPlanItem, pages: Map<string, ScopePage>) =>
  item.lectureNumber ?? (item.pageId ? (pages.get(item.pageId)?.lectureNumber ?? null) : null)

/**
 * Each lecture of the scope, in order: done when every task about it is, planned while one is open, and a gap when no
 * task mentions it. A task about the lecture as a whole counts for all of its pages.
 */
export function planCoverage(days: ExamPlanDay[], scope: ScopePage[]): LectureCoverage[] {
  const byId = new Map(scope.map((p) => [p.id, p]))
  const items = days.flatMap((d) => d.items)
  const opened = new Set(items.map((i) => i.pageId))
  const lectures = [...new Set(scope.map((p) => p.lectureNumber))].sort(
    (a, b) => (a ?? Number.MAX_SAFE_INTEGER) - (b ?? Number.MAX_SAFE_INTEGER),
  )
  return lectures.map((lectureNumber) => {
    const pages = scope.filter((p) => p.lectureNumber === lectureNumber)
    const about = items.filter((i) =>
      lectureNumber === null
        ? i.pageId !== null && pages.some((p) => p.id === i.pageId)
        : lectureOf(i, byId) === lectureNumber,
    )
    const done = about.filter((i) => i.done).length
    const whole = about.some((i) => i.pageId === null)
    return {
      lectureNumber,
      state: !about.length ? 'gap' : done === about.length ? 'done' : 'planned',
      tasks: about.length,
      done,
      missing: whole ? [] : pages.filter((p) => !opened.has(p.id)),
    }
  })
}

/** What a lecture's own practice says about it, from the server. */
export interface LectureSignals {
  lectureNumber: number
  /** Saved questions missed on two or more attempts. */
  recurring: number
  /** Questions of the latest mock exam graded partly or incorrect. */
  mockMissed: number
  /** Practice problems answered wrong recently, when the latest was wrong too. */
  practiceWrong: number
}

/** What the server knows for a plan's review. */
export interface PlanReviewData {
  /** The pages the plan was made for; null for every page of the course. */
  scopePageIds: string[] | null
  signals: LectureSignals[]
}

export type PlanChangeKind = 'overdue' | 'recurring' | 'mock' | 'practice' | 'gap'

export interface PlanChange {
  /** The task's id when it moves, else a key made of the kind, lecture and page. */
  id: string
  kind: PlanChangeKind
  lectureNumber: number | null
  /** The task to move, or the page a new task opens. */
  task: ExamPlanItem | null
  page: ScopePage | null
  /** How many questions the reason counts. */
  count: number
  minutes: number
  /** The day it was on, for a task that moves. */
  from: string | null
  /** The day with time for it; null when no study day has. */
  to: string | null
}

const ORDER: PlanChangeKind[] = ['overdue', 'recurring', 'mock', 'practice', 'gap']

/**
 * Changes worth making, most pressing first: unfinished tasks of past days, then a practice task for each lecture
 * that keeps going wrong (one, for its strongest reason, unless one is already planned), then the scope's pages no
 * task opens. Each goes on the study day with the most time left that can still hold it within the minutes a day;
 * one that fits nowhere has no day. Finished tasks are never touched. `skip` leaves changes out, which frees their
 * time for the rest.
 */
export function planChanges(o: {
  days: ExamPlanDay[]
  scope: ScopePage[]
  signals: LectureSignals[]
  pageMinutes: Record<string, number>
  budget: number
  today: string
  examDate: string
  weekdays: number[]
  skip?: Set<string>
}): PlanChange[] {
  const pages = new Map(o.scope.map((p) => [p.id, p]))
  const inScope = new Set(o.scope.map((p) => p.lectureNumber))
  const change = (c: Partial<PlanChange> & Pick<PlanChange, 'id' | 'kind' | 'minutes'>): PlanChange => ({
    lectureNumber: null,
    task: null,
    page: null,
    count: 0,
    from: null,
    to: null,
    ...c,
  })
  const wanted: PlanChange[] = []
  for (const day of o.days)
    if (day.date < o.today)
      for (const task of day.items)
        if (!task.done)
          wanted.push(
            change({
              id: task.id,
              kind: 'overdue',
              task,
              lectureNumber: lectureOf(task, pages),
              minutes: taskMinutes(task, o.pageMinutes),
              from: day.date,
            }),
          )
  // A lecture with a task of its own still to do (not a page to read) is already being practised.
  const practised = new Set(
    o.days.flatMap((d) =>
      d.items
        .filter((i) => !i.done && i.pageId === null && i.lectureNumber != null)
        .map((i) => i.lectureNumber),
    ),
  )
  for (const s of o.signals) {
    if (!inScope.has(s.lectureNumber) || practised.has(s.lectureNumber)) continue
    const [kind, count] =
      s.recurring > 0
        ? (['recurring', s.recurring] as const)
        : s.mockMissed > 0
          ? (['mock', s.mockMissed] as const)
          : (['practice', s.practiceWrong] as const)
    if (count > 0)
      wanted.push(
        change({
          id: `${kind}:${s.lectureNumber}`,
          kind,
          lectureNumber: s.lectureNumber,
          count,
          minutes: FREE_TASK_MINUTES,
        }),
      )
  }
  for (const lecture of planCoverage(o.days, o.scope))
    for (const page of lecture.missing)
      wanted.push(
        change({
          id: `gap:${page.id}`,
          kind: 'gap',
          lectureNumber: page.lectureNumber,
          page,
          minutes: taskMinutes({ pageId: page.id }, o.pageMinutes),
        }),
      )
  wanted.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind))

  // The time left on each study day, counting the tasks still to do on it.
  const left = new Map(studyDates(o.today, o.examDate, o.weekdays).map((date) => [date, o.budget]))
  for (const day of o.days) {
    const time = left.get(day.date)
    if (time !== undefined)
      left.set(
        day.date,
        time - day.items.filter((i) => !i.done).reduce((n, i) => n + taskMinutes(i, o.pageMinutes), 0),
      )
  }
  return wanted.map((c) => {
    if (o.skip?.has(c.id)) return c
    let to: string | null = null
    for (const [date, time] of left)
      if (time >= c.minutes && (to === null || time > (left.get(to) as number))) to = date
    if (to !== null) left.set(to, (left.get(to) as number) - c.minutes)
    return { ...c, to }
  })
}

/**
 * The plan with the chosen changes: tasks moved, new ones added, everything else as it was. `focus` words a new task.
 */
export function applyPlanChanges(
  days: ExamPlanDay[],
  changes: PlanChange[],
  focus: (change: PlanChange) => string,
  newId: () => string = () => crypto.randomUUID(),
): ExamPlanDay[] {
  const placed = changes.filter((c) => c.to !== null)
  const moving = new Set(placed.flatMap((c) => (c.task ? [c.task.id] : [])))
  const byDate = new Map(days.map((d) => [d.date, d.items.filter((i) => !moving.has(i.id))]))
  for (const c of placed) {
    const item: ExamPlanItem = c.task ?? {
      id: newId(),
      pageId: c.page?.id ?? null,
      pageTitle: c.page?.title ?? null,
      focus: focus(c),
      done: false,
      // A page's lecture comes from the page.
      ...(!c.page && c.lectureNumber !== null && { lectureNumber: c.lectureNumber }),
    }
    byDate.set(c.to as string, [...(byDate.get(c.to as string) ?? []), item])
  }
  return [...byDate.entries()]
    .filter(([, items]) => items.length)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => ({ date, items }))
}
