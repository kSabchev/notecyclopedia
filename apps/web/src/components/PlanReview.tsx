import type { ExamPlan, PageSummary } from '@nc/shared'
import {
  type ExamPlanDay,
  type LectureCoverage,
  type PlanChange,
  applyPlanChanges,
  planChanges,
  planCoverage,
} from '@nc/study'
import { useQuery } from '@tanstack/react-query'
import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useDayLabel } from '../lib/format'
import { studyKeys } from '../lib/queryKeys'
import { Button, ErrorNote } from './ui'

const STATE_CLS: Record<LectureCoverage['state'], string> = {
  done: 'border-line bg-surface text-ok',
  planned: 'border-line bg-surface text-ink',
  gap: 'border-note-line bg-note text-ink',
}
const STATE_SIGN: Record<LectureCoverage['state'], string> = { done: '✓', planned: '○', gap: '!' }

/**
 * How much of the exam the plan covers, and changes worth making: late tasks, lectures that keep going wrong and
 * pages no task opens, each on a day with time for it (no AI). Nothing changes until the student applies the ones
 * ticked; finished tasks stay as they are.
 */
export function PlanReview({
  plan,
  pages,
  pageMinutes,
  budget,
  today,
  onApply,
}: {
  plan: ExamPlan
  pages: PageSummary[]
  pageMinutes: Record<string, number>
  budget: number
  today: string
  onApply: (days: ExamPlanDay[]) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const dayLabel = useDayLabel('short')
  const review = useQuery({
    queryKey: studyKeys.planReview(plan.id),
    queryFn: () => api.study.planReview(plan.id),
    // Practice done since the plan was last open counts.
    staleTime: 0,
  })
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const data = review.data
  const scope = useMemo(() => {
    const chosen = data?.scopePageIds && new Set(data.scopePageIds)
    return pages
      .filter((p) => !chosen || chosen.has(p.id))
      .map(({ id, title, lectureNumber }) => ({ id, title, lectureNumber }))
  }, [data, pages])
  const coverage = useMemo(() => planCoverage(plan.days, scope), [plan.days, scope])
  const changes = useMemo(
    () =>
      data && plan.examDate > today
        ? planChanges({
            days: plan.days,
            scope,
            signals: data.signals,
            pageMinutes,
            budget,
            today,
            examDate: plan.examDate,
            weekdays: plan.studyWeekdays,
            skip,
          })
        : [],
    [data, plan, scope, pageMinutes, budget, today, skip],
  )
  if (review.error) return <ErrorNote error={review.error} />
  if (!data || !scope.length) return null

  const lecture = (n: number | null) => (n === null ? t('overview.other') : t('page.lectureNumber', { n }))
  const focus = (c: PlanChange) =>
    c.page ? t('planReview.focusPage') : t('planReview.focus', { lecture: lecture(c.lectureNumber) })
  const chosen = changes.filter((c) => !skip.has(c.id) && c.to !== null)
  const unplaced = changes.filter((c) => !skip.has(c.id) && c.to === null)
  const covered = coverage.filter((c) => c.state !== 'gap').length
  const reason = (c: PlanChange) =>
    c.kind === 'overdue'
      ? t('planReview.reason.overdue', { date: dayLabel(c.from as string) })
      : t(`planReview.reason.${c.kind}`, { count: c.count })

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-5"
    >
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="m-0 text-base font-bold">
          {t('planReview.title')}
        </h2>
        <p className="m-0 text-sm text-muted">
          {t('planReview.covered', { covered, count: coverage.length })}
        </p>
      </div>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={t('planReview.lectures')}>
        {coverage.map((c) => (
          <li
            key={c.lectureNumber ?? 'none'}
            className={`rounded-md border px-2.5 py-1 text-[13px] ${STATE_CLS[c.state]}`}
          >
            <span aria-hidden="true">{STATE_SIGN[c.state]} </span>
            <strong>{lecture(c.lectureNumber)}</strong>{' '}
            {c.state === 'gap'
              ? t('planReview.gap')
              : t('planReview.tasks', { done: c.done, count: c.tasks })}
            {c.state !== 'gap' &&
              c.missing.length > 0 &&
              ` · ${t('planReview.missing', { count: c.missing.length })}`}
          </li>
        ))}
      </ul>
      {changes.length === 0 ? (
        <p className="m-0 text-sm text-muted">{t('planReview.nothing')}</p>
      ) : (
        <details>
          <summary className="cursor-pointer py-1 text-sm font-semibold">
            {t('planReview.changes', { count: changes.length })}
          </summary>
          <p className="m-0 my-2 text-sm text-muted">{t('planReview.how', { budget })}</p>
          <ul className="m-0 flex list-none flex-col p-0">
            {changes.map((c) => (
              <li key={c.id} className="border-t border-line-soft py-2.5">
                <label className="flex cursor-pointer items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-accent"
                    checked={!skip.has(c.id)}
                    onChange={(e) =>
                      setSkip((s) => {
                        const next = new Set(s)
                        if (e.target.checked) next.delete(c.id)
                        else next.add(c.id)
                        return next
                      })
                    }
                  />
                  <span className="flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]">
                    <span className="font-semibold">
                      {c.task ? c.task.focus : c.page ? c.page.title : focus(c)}
                      {c.lectureNumber !== null && (c.task || c.page) && (
                        <span className="font-normal text-muted"> · {lecture(c.lectureNumber)}</span>
                      )}
                    </span>
                    <span className="text-muted">{reason(c)}</span>
                    <span className={!skip.has(c.id) && c.to === null ? 'text-danger' : 'text-muted'}>
                      {skip.has(c.id)
                        ? t('planReview.leftOut')
                        : c.to === null
                          ? t('planReview.noRoom', { minutes: c.minutes })
                          : t(c.task ? 'planReview.moveTo' : 'planReview.addTo', {
                              date: dayLabel(c.to),
                              minutes: c.minutes,
                            })}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-3">
            <Button
              size="sm"
              variant="primary"
              disabled={!chosen.length}
              onClick={() => {
                onApply(applyPlanChanges(plan.days, chosen, focus))
                setSkip(new Set())
              }}
            >
              {t('planReview.apply', { count: chosen.length })}
            </Button>
            {unplaced.length > 0 && (
              <span className="text-sm text-muted">
                {t('planReview.unplaced', { count: unplaced.length })}
              </span>
            )}
          </div>
        </details>
      )}
    </section>
  )
}
