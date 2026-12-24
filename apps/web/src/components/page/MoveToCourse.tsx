import type { Page } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { keys } from '../../lib/queryKeys'
import { useConfirm, useToast } from '../FeedbackProvider'
import { Spinner } from '../feedback'
import { btn, inputCls } from '../ui'

/** Move a page to another course you can edit, with its files and calculators. Shown to editors. */
export function MoveToCourse({ page: p }: { page: Page }) {
  const { t } = useTranslation()
  const toast = useToast()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const pageId = p.id
  const [moveTarget, setMoveTarget] = useState('')
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const moveCourses = courses.data?.filter((item) => item.role !== 'viewer' && item.id !== p.courseId) ?? []
  const move = useMutation({
    mutationFn: () => api.pages.move(pageId, moveTarget),
    onSuccess: async (moved) => {
      qc.setQueryData(keys.page(pageId), moved)
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.pages.any }),
        qc.invalidateQueries({ queryKey: keys.files.any }),
        qc.invalidateQueries({ queryKey: keys.formulas.any }),
        qc.invalidateQueries({ queryKey: keys.calculators }),
      ])
      setMoveTarget('')
      toast(t('toast.moved', { course: courses.data?.find((c) => c.id === moved.courseId)?.name ?? '' }))
    },
  })

  if (!moveCourses.length) return null
  return (
    <section className="flex flex-col gap-3 border-t border-line-soft pt-5">
      <label htmlFor="move-course" className="text-sm font-semibold text-muted">
        {t('page.moveToCourse')}
      </label>
      <div className="flex flex-wrap gap-2">
        <select
          id="move-course"
          className={`${inputCls} min-w-0 flex-1`}
          value={moveTarget}
          onChange={(event) => setMoveTarget(event.target.value)}
        >
          <option value="">{t('page.selectCourse')}</option>
          {moveCourses.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={btn('secondary', 'sm')}
          disabled={!moveTarget || move.isPending}
          onClick={async () => {
            const targetName = moveCourses.find((item) => item.id === moveTarget)?.name
            if (!targetName) return
            const ok = await confirm({
              title: t('page.confirmMove', { course: targetName }),
              confirmLabel: t('page.move'),
            })
            if (ok) move.mutate()
          }}
        >
          {move.isPending && <Spinner />}
          {move.isPending ? t('page.moving') : t('page.move')}
        </button>
      </div>
      <p className="m-0 text-xs text-muted">{t('page.moveHint')}</p>
      {move.error && (
        <p role="alert" className="m-0 text-sm text-danger">
          {move.error.message}
        </p>
      )}
    </section>
  )
}
