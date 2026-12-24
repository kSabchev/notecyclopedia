import { useMutation, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'
import { Spinner } from './feedback'
import { ErrorNote, btn, inputCls } from './ui'

const COLORS = ['#1F3FBF', '#B85C00', '#16181D', '#2F7D4F', '#7A3FB8']

export function NewCourse({ onDone, autoFocus = false }: { onDone?: () => void; autoFocus?: boolean }) {
  const { t } = useTranslation()
  const id = useId()
  const qc = useQueryClient()
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLORS[0])
  const create = useMutation({
    mutationFn: () => api.courses.create({ name, color }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: keys.courses })
      onDone?.()
    },
  })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (name.trim() && !create.isPending) create.mutate()
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-2 rounded-[10px] border border-line bg-bg p-3">
      <label htmlFor={id} className="text-[13px] font-semibold text-muted">
        {t('course.name')}
      </label>
      <input
        id={id}
        autoFocus={autoFocus}
        className={inputCls}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div role="radiogroup" aria-label={t('course.colorLabel')} className="flex flex-wrap gap-2">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={c === color}
            aria-label={c}
            onClick={() => setColor(c)}
            className={`h-7 w-7 rounded-md border-2 ${c === color ? 'border-ink' : 'border-transparent'}`}
            style={{ background: c }}
          />
        ))}
      </div>
      <button type="submit" className={btn('primary', 'sm')} disabled={create.isPending || !name.trim()}>
        {create.isPending && <Spinner />}
        {t('course.create')}
      </button>
      <ErrorNote error={create.error} />
    </form>
  )
}

export function CourseSetup({ viewerOnly, compact = false }: { viewerOnly: boolean; compact?: boolean }) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  return (
    <section className="flex max-w-xl flex-col gap-3 rounded-[14px] border border-line bg-surface p-5">
      <h2 className="m-0 text-xl font-bold">{t('course.setup')}</h2>
      <p className="m-0 text-sm text-muted">{t(viewerOnly ? 'course.viewerHint' : 'course.setupHint')}</p>
      {compact && !expanded ? (
        <button type="button" className={btn('primary')} onClick={() => setExpanded(true)}>
          {t('course.start')}
        </button>
      ) : (
        <NewCourse autoFocus={compact} />
      )}
    </section>
  )
}
