import { type ExamPlan, type ExamPlanItem, type FileAsset, type PageSummary, daysBetween } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { todayLocal } from '../lib/format'
import { overviewAnchor, taskLecture } from '../lib/links'
import { LectureQuiz } from './LectureQuiz'
import { btn, inputCls } from './ui'

/** Pieces both the exam prep list (Study.tsx) and a revision plan (StudyPlan.tsx) show. */

/**
 * A task's lecture and calculators as links, and **Link** to set them: a lecture of the plan's course and any of
 * your calculators (those tagged with the course first).
 */
export function TaskLinks({
  item,
  courseId,
  lectures,
  pageLecture,
  onChange,
  ai = false,
  quizzable = () => false,
}: {
  item: ExamPlanItem
  courseId: string
  /** The course's lecture numbers (from its pages and originals). */
  lectures: number[]
  pageLecture: (pageId: string) => number | null | undefined
  onChange: (change: Partial<ExamPlanItem>) => void
  /** AI is set up: offer *Quiz me on this* and *Ask the tutor*, which use it only when clicked. */
  ai?: boolean
  /** Whether a lecture has pages to quiz on. */
  quizzable?: (lecture: number) => boolean
}) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [quizzing, setQuizzing] = useState(false)
  const calculators = useQuery({
    queryKey: ['calculators'],
    queryFn: api.calculators.list,
    select: (rows) => rows.filter((c) => !c.archivedAt),
  })
  const lecture = taskLecture(item, pageLecture)
  // Saved quiz questions of the task's lecture: a link to practise them.
  const quizStats = useQuery({ queryKey: ['quiz-stats'], queryFn: api.lectures.quizStats })
  const practisable =
    lecture !== null &&
    quizStats.data?.some((s) => s.courseId === courseId && s.lectureNumber === lecture && s.saved > 0)
  // No saved questions yet: AI writes the first ones, when asked.
  const firstQuiz = ai && lecture !== null && !practisable && quizzable(lecture)
  const linked = (item.calculatorIds ?? [])
    .map((id) => calculators.data?.find((c) => c.id === id))
    .filter((c) => c !== undefined)
  const choices = [...(calculators.data ?? [])].sort(
    (a, b) =>
      Number(b.courseId === courseId) - Number(a.courseId === courseId) || a.name.localeCompare(b.name),
  )
  const chip = 'rounded-md bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink no-underline'
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {lecture !== null && (
          <Link
            to="/courses/$courseId/overview"
            params={{ courseId }}
            hash={overviewAnchor(lecture)}
            className={chip}
          >
            {t('page.lectureNumber', { n: lecture })}
          </Link>
        )}
        {practisable && (
          <Link
            to="/study/practice"
            search={{ courseId, lecture: lecture ?? undefined }}
            aria-label={`${t('practice.practiseLecture')}: ${t('page.lectureNumber', { n: lecture })}`}
            className={chip}
          >
            {t('practice.practiseLecture')}
          </Link>
        )}
        {firstQuiz && !quizzing && (
          <button
            type="button"
            aria-label={`${t('study.quizMe')}: ${t('page.lectureNumber', { n: lecture })}`}
            className={`${chip} cursor-pointer border-0`}
            onClick={() => setQuizzing(true)}
          >
            {t('study.quizMe')}
          </button>
        )}
        {ai && item.pageId && (
          <Link
            to="/ai"
            search={{
              mode: 'tutor',
              pageId: item.pageId,
              q: t('study.tutorAsk', { page: item.pageTitle ?? '', focus: item.focus }),
            }}
            aria-label={`${t('study.askTutor')}: ${item.pageTitle ?? item.focus}`}
            className={chip}
          >
            {t('study.askTutor')}
          </Link>
        )}
        {linked.map((c) => (
          <Link key={c.id} to="/calculators/$calcId" params={{ calcId: c.id }} className={chip}>
            {c.name}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={open}
          aria-label={t('connect.linkTask', { task: item.focus })}
          className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-accent"
          onClick={() => setOpen((value) => !value)}
        >
          {t('connect.link')}
        </button>
      </div>
      {quizzing && lecture !== null && (
        <section aria-label={t('lectures.quizTitle')}>
          <LectureQuiz
            courseId={courseId}
            lectureNumber={lecture}
            ai={ai}
            autoStart
            onClose={() => setQuizzing(false)}
          />
        </section>
      )}
      {open && (
        <fieldset className="m-0 flex flex-col gap-2 rounded-[10px] border border-line bg-surface-2 p-3">
          <legend className="sr-only">{t('connect.linkTask', { task: item.focus })}</legend>
          <label className="flex items-center gap-2 text-xs font-semibold text-muted">
            {t('connect.taskLecture')}
            <select
              aria-label={t('connect.taskLecture')}
              className={`${inputCls} min-h-8 py-0.5 text-sm`}
              value={item.lectureNumber ?? ''}
              onChange={(e) => onChange({ lectureNumber: e.target.value ? Number(e.target.value) : null })}
            >
              <option value="">
                {item.pageId && pageLecture(item.pageId) != null
                  ? t('page.lectureNumber', { n: pageLecture(item.pageId) })
                  : t('connect.noLecture')}
              </option>
              {lectures.map((n) => (
                <option key={n} value={n}>
                  {t('page.lectureNumber', { n })}
                </option>
              ))}
            </select>
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted">{t('connect.taskCalculators')}</span>
            {choices.length === 0 && <span className="text-xs text-muted">{t('connect.noCalculators')}</span>}
            <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
              {choices.map((c) => (
                <label key={c.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={(item.calculatorIds ?? []).includes(c.id)}
                    onChange={(e) => {
                      const ids = new Set(item.calculatorIds ?? [])
                      if (e.target.checked) ids.add(c.id)
                      else ids.delete(c.id)
                      onChange({ calculatorIds: [...ids].slice(0, 10) })
                    }}
                  />
                  {c.name}
                </label>
              ))}
            </div>
          </div>
          <button
            type="button"
            className={`${btn('secondary', 'sm')} self-start`}
            onClick={() => setOpen(false)}
          >
            {t('connect.done')}
          </button>
        </fieldset>
      )}
    </div>
  )
}

export function Countdown({ examDate }: { examDate: string }) {
  const { t } = useTranslation()
  const left = daysBetween(todayLocal(), examDate)
  if (left < 0) return <>{t('study.examPassed')}</>
  if (left === 0) return <>{t('study.examToday')}</>
  return <>{t('study.daysLeft', { count: left })}</>
}

export const progressOf = (plan: ExamPlan) => {
  const items = plan.days.flatMap((d) => d.items)
  return { done: items.filter((i) => i.done).length, total: items.length }
}

/** A task without a page (a practice run, a mock exam) is counted as this long. */
export const FREE_TASK_MINUTES = 30

/** About how long a task takes: its page's minutes, or `FREE_TASK_MINUTES` without one. */
export const taskMinutes = (item: ExamPlanItem, pageMinutes: Record<string, number> | undefined) =>
  (item.pageId && pageMinutes?.[item.pageId]) || FREE_TASK_MINUTES

/** A day's minutes against the minutes a day; past it by more than a sixth, it says so. */
export function DayLoad({ minutes, budget }: { minutes: number; budget: number }) {
  const { t } = useTranslation()
  const over = minutes > budget * 1.15
  return (
    <span
      className={`rounded-md px-2 py-0.5 text-xs font-semibold ${over ? 'border border-note-line bg-note text-ink' : 'text-muted'}`}
    >
      {t('study.dayLoad', { minutes, budget })}
      {over && <span className="sr-only">. {t('study.dayOver')}</span>}
    </span>
  )
}

/**
 * The lectures a plan day is about, each with what to study from: its original (slides or PDF), its pages and its
 * example problems. No AI.
 */
export function DayLectures({
  courseId,
  lectures,
  pages,
  original,
}: {
  courseId: string
  lectures: number[]
  pages: PageSummary[]
  original: (courseId: string, n: number) => FileAsset | undefined
}) {
  const { t } = useTranslation()
  if (!lectures.length) return null
  const link = 'text-sm font-medium'
  return (
    <div className="flex flex-col gap-2 rounded-[10px] bg-surface-2 px-3 py-2">
      {lectures.map((n) => {
        const file = original(courseId, n)
        const ofLecture = pages.filter((p) => p.lectureNumber === n)
        const parts = ofLecture.filter((p) => p.type !== 'seminar')
        const problems = ofLecture.filter((p) => p.type === 'seminar')
        return (
          <section
            key={n}
            aria-label={t('page.lectureNumber', { n })}
            className="flex flex-wrap items-baseline gap-x-3 gap-y-1"
          >
            <Link
              to="/courses/$courseId/overview"
              params={{ courseId }}
              hash={overviewAnchor(n)}
              className="text-xs font-bold uppercase tracking-wide text-muted no-underline hover:text-accent"
            >
              {t('page.lectureNumber', { n })}
            </Link>
            {file && (
              <a
                href={api.files.url(file.id, true)}
                target="_blank"
                rel="noreferrer"
                aria-label={`${t('lectures.openOriginal')}: ${file.name}`}
                className={link}
              >
                {t('study.original')}
              </a>
            )}
            {parts.map((p) => (
              <Link key={p.id} to="/pages/$pageId" params={{ pageId: p.id }} className={link}>
                {p.title}
              </Link>
            ))}
            {problems.length > 0 && <span className="text-xs text-muted">{t('lectures.problems')}:</span>}
            {problems.map((p) => (
              <Link key={p.id} to="/pages/$pageId" params={{ pageId: p.id }} className={link}>
                {p.title}
              </Link>
            ))}
          </section>
        )
      })}
    </div>
  )
}
