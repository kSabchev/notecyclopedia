import type { FileAsset } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ArticlePlan, api } from '../../lib/api'
import { keys } from '../../lib/queryKeys'
import { ErrorNote, btn } from '../ui'

/** How long typing pauses before the estimate follows it. */
const SETTLE_MS = 400

/**
 * Before an article is drafted from a PDF, or from a file long enough to take several parts: which pages (a PDF's
 * "20-35, 37-42", blank for all), and what that takes: its size, the number of parts and about what it costs.
 * Nothing is sent to AI until the user drafts.
 */
export function ArticleSetupDialog({
  file,
  initial,
  onDraft,
  onCancel,
}: {
  file: FileAsset
  /** The plan for the whole file. */
  initial: ArticlePlan
  onDraft: (pages: string, plan: ArticlePlan) => void
  onCancel: () => void
}) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [pages, setPages] = useState('')
  const [settled, setSettled] = useState('')
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  useEffect(() => {
    const id = setTimeout(() => setSettled(pages.trim()), SETTLE_MS)
    return () => clearTimeout(id)
  }, [pages])
  const planQuery = useQuery({
    queryKey: keys.articlePlan(file.id, settled),
    queryFn: () => api.files.articlePlan(file.id, settled),
    enabled: settled !== '',
    retry: false,
  })
  const plan = settled ? planQuery.data : initial
  // The plan must be for what is typed now, not what was typed a moment ago.
  const ready = pages.trim() === settled && !!plan && !planQuery.isFetching && !(settled && planQuery.isError)
  const tooLong = !!plan && plan.parts > plan.maxParts
  const pdf = initial.pageCount !== null

  return (
    <dialog
      ref={dialog}
      aria-labelledby="article-setup-title"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
      className="m-auto w-[min(480px,calc(100vw-32px))] rounded-[14px] border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
    >
      <form
        method="dialog"
        className="flex flex-col gap-4 p-6"
        onSubmit={(e) => {
          e.preventDefault()
          if (ready && plan && !tooLong) onDraft(settled, plan)
        }}
      >
        <h2 id="article-setup-title" className="m-0 text-lg font-bold">
          {pdf
            ? t('files.articleFrom', { name: file.name })
            : t('files.splitTitle', { count: initial.parts })}
        </h2>
        {pdf && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="article-pages" className="text-[13px] font-semibold text-muted">
              {t('files.pagesLabel', { count: initial.pageCount ?? 0 })}
            </label>
            <input
              id="article-pages"
              value={pages}
              onChange={(e) => setPages(e.target.value)}
              placeholder={t('files.pagesPlaceholder')}
              autoComplete="off"
              className="rounded-[10px] border border-line bg-surface px-3 py-2 text-[15px]"
            />
            <p className="m-0 text-xs text-muted">{t('files.pagesHint')}</p>
          </div>
        )}
        <div aria-live="polite" className="text-[15px] text-ink-2">
          {settled && planQuery.isError ? (
            <ErrorNote error={planQuery.error} />
          ) : !plan || !ready ? (
            <p className="m-0 text-muted">{t('files.planChecking')}</p>
          ) : tooLong ? (
            <p className="m-0">
              {t(pdf ? 'files.planTooLongPdf' : 'files.planTooLong', {
                count: plan.parts,
                max: plan.maxParts,
              })}
            </p>
          ) : (
            <p className="m-0">
              {plan.pages && `${t('files.planPages', { pages: plan.pages })} `}
              {plan.parts === 1
                ? t('files.planOne', {
                    chars: plan.chars.toLocaleString(),
                    cost: plan.estimateUsd.toFixed(2),
                  })
                : t('files.splitBody', { count: plan.parts, cost: plan.estimateUsd.toFixed(2) })}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btn('secondary')} onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="submit" disabled={!ready || tooLong} className={btn('primary')}>
            {plan && plan.parts > 1 && ready && !tooLong
              ? t('files.splitConfirm', { count: plan.parts })
              : t('files.draftArticle')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
