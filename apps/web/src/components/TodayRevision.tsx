import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { invalidatePlans, studyKeys } from '../lib/queryKeys'
import { CalendarIcon } from './Icons'
import { ErrorNote } from './ui'

/**
 * Today's tasks from your revision plans, on the home page, ticked off in place. Hidden when no plan has a task
 * today or anything to catch up.
 */
export function TodayRevision({ className = '' }: { className?: string }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const today = useQuery({ queryKey: studyKeys.today, queryFn: api.study.today })
  /** Ticks shown at once, while they are saved. */
  const [ticked, setTicked] = useState<Record<string, boolean>>({})
  const [error, setError] = useState<unknown>(null)
  const plans = today.data?.plans ?? []
  if (!plans.length) return null

  const toggle = (planId: string, itemId: string, done: boolean) => {
    setTicked((x) => ({ ...x, [itemId]: done }))
    setError(null)
    api.study
      .setTaskDone(planId, itemId, done)
      .then((plan) => {
        qc.setQueryData(studyKeys.plan(planId), plan)
        invalidatePlans(qc)
      })
      .catch((e) => {
        setTicked((x) => ({ ...x, [itemId]: !done }))
        setError(e)
      })
  }

  return (
    <section
      aria-labelledby="h-today-revision"
      className={`flex min-w-0 flex-col gap-3 rounded-[14px] border border-line bg-surface p-5 ${className}`}
    >
      <h2 id="h-today-revision" className="m-0 flex items-center gap-2 text-lg font-bold">
        <CalendarIcon className="text-accent" />
        {t('study.todayTitle')}
      </h2>
      {plans.map((plan) => (
        <div key={plan.planId} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-semibold">{plan.title}</span>
            <Link to="/study/$planId" params={{ planId: plan.planId }} className="text-sm font-semibold">
              {t('study.openPlan')} →
            </Link>
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {plan.items.map((item) => {
              const done = ticked[item.id] ?? item.done
              return (
                <li key={item.id} className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    aria-label={item.focus}
                    className="mt-1 h-[18px] w-[18px] shrink-0 accent-accent"
                    checked={done}
                    onChange={(e) => toggle(plan.planId, item.id, e.target.checked)}
                  />
                  {/* On a phone the page link goes under the task instead of squeezing it. */}
                  <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3">
                    <span className={`flex-[1_1_12rem] ${done ? 'text-muted line-through' : ''}`}>
                      {item.focus}
                    </span>
                    {item.pageId && (
                      <Link to="/pages/$pageId" params={{ pageId: item.pageId }} className="text-sm">
                        {item.pageTitle}
                      </Link>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          {plan.overdue > 0 && (
            <Link to="/study/$planId" params={{ planId: plan.planId }} className="text-sm">
              {t('study.overdue', { count: plan.overdue })}
            </Link>
          )}
        </div>
      ))}
      <ErrorNote error={error} />
    </section>
  )
}
