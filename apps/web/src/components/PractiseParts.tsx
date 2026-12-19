import { type Calculator, practiceProblem } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { Markdown } from './Markdown'
import { PracticeProblem } from './calculator/PracticeProblem'
import { Empty, SectionHeader, btn } from './ui'

/** Pieces of Practise (routes/Practice.tsx) besides the saved questions: today's question and practice problems. */

/** Today's daily question, or a way to get it; its answer and the archive are on Daily questions. */
export function TodaysQuestion() {
  const { t } = useTranslation()
  const today = useQuery({ queryKey: ['daily', 'today'], queryFn: api.daily.today })
  const q = today.data?.question
  const rating =
    q?.rating === 'got' ? t('lectures.gotIt') : q?.rating === 'missed' ? t('lectures.notYet') : null
  return (
    <section aria-labelledby="practise-today" className="flex flex-col gap-3">
      <SectionHeader id="practise-today" title={t('practise.today')} />
      <div className="flex flex-col gap-2 rounded-[12px] border border-line bg-surface px-4 py-3">
        {q ? (
          <>
            <span className="text-xs font-semibold text-muted">
              {q.pageTitle} · {q.topic}
              {rating && <span className="ml-2 rounded-md bg-line-soft px-2 py-0.5 text-ink">{rating}</span>}
            </span>
            <Markdown text={q.question} />
          </>
        ) : (
          <p className="m-0 text-sm text-muted">{t('practise.noToday')}</p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Link to="/daily" className={btn(q ? 'secondary' : 'primary', 'sm')}>
            {q ? t('practise.openToday') : t('practise.getToday')}
          </Link>
          <Link to="/daily" hash="h-all" className="text-sm font-semibold">
            {t('practise.allDaily')}
          </Link>
        </div>
      </div>
    </section>
  )
}

/**
 * Practice problems from the course's calculators (of the chosen lecture, if one is chosen): new numbers each time,
 * checked without AI. One is open at a time.
 */
export function PracticeProblems({ courseId, lecture }: { courseId: string; lecture?: number }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState<string | null>(null)
  const calculators = useQuery({
    queryKey: ['calculators'],
    queryFn: api.calculators.list,
    select: (rows) => rows.filter((c) => !c.archivedAt),
  })
  // Only those that can make a problem: some input to vary and an answer to check.
  const usable = (c: Calculator) =>
    c.courseId === courseId &&
    (lecture === undefined || c.lectureNumber === lecture) &&
    c.spec.inputs.length > 0 &&
    c.spec.outputs.length > 0 &&
    practiceProblem(c.spec, 1) !== null
  const list = (calculators.data ?? [])
    .filter(usable)
    .sort((a, b) => (a.lectureNumber ?? 1e9) - (b.lectureNumber ?? 1e9) || a.name.localeCompare(b.name))
  return (
    <section aria-labelledby="practise-problems" className="flex flex-col gap-3">
      <SectionHeader id="practise-problems" title={t('practise.problems')} />
      {!list.length ? (
        <Empty>{t('practise.noProblems')}</Empty>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {list.map((c) => (
            <li key={c.id} className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-3">
                <Link to="/calculators/$calcId" params={{ calcId: c.id }} className="font-semibold">
                  {c.name}
                </Link>
                {c.lectureNumber !== null && (
                  <span className="text-xs text-muted">
                    {t('page.lectureNumber', { n: c.lectureNumber })}
                  </span>
                )}
                {open !== c.id && (
                  <button
                    type="button"
                    aria-label={`${t('calc.practice.button')}: ${c.name}`}
                    className={btn('secondary', 'sm')}
                    onClick={() => setOpen(c.id)}
                  >
                    {t('calc.practice.button')}
                  </button>
                )}
              </div>
              {open === c.id && <PracticeProblem spec={c.spec} onClose={() => setOpen(null)} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * Home's quiet count of saved questions marked *Not yet*, linking to Practise (for their course, when they are all in
 * one). A count, not a reminder: nothing shows when there are none.
 */
export function RevisitCount() {
  const { t } = useTranslation()
  const stats = useQuery({ queryKey: ['quiz-stats'], queryFn: api.lectures.quizStats })
  const due = (stats.data ?? []).filter((s) => s.toRevisit > 0)
  const count = due.reduce((n, s) => n + s.toRevisit, 0)
  if (!count) return null
  const courses = new Set(due.map((s) => s.courseId))
  const courseId = courses.size === 1 ? due[0]?.courseId : undefined
  return (
    <p className="m-0 -mt-6 text-sm text-muted">
      {t('practise.toRevisit', { count })}{' '}
      <Link to="/practise" search={{ courseId }} className="font-semibold">
        {t('practise.goPractise')}
      </Link>
    </p>
  )
}
