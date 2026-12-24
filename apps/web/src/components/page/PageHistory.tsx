import type { Page } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ApiError, api } from '../../lib/api'
import { timeAgo } from '../../lib/format'
import { keys } from '../../lib/queryKeys'
import { useConfirm, useToast } from '../FeedbackProvider'
import { RevisionChanges } from '../RevisionChanges'
import { Spinner } from '../feedback'
import { ErrorNote, btn } from '../ui'

/** A page's History tab: its revisions, each one's changes, and restoring an earlier one (editors only). */
export function PageHistory({ page: p, canEdit }: { page: Page; canEdit: boolean }) {
  const { t } = useTranslation()
  const toast = useToast()
  const confirm = useConfirm()
  const qc = useQueryClient()
  const pageId = p.id
  const [openRevision, setOpenRevision] = useState<number | null>(null)
  const revisions = useQuery({
    queryKey: keys.revisions(pageId),
    queryFn: () => api.pages.revisions(pageId),
  })
  const restore = useMutation({
    mutationFn: ({ rev, baseRevision }: { rev: number; baseRevision: number }) =>
      api.pages.restore(pageId, rev, { baseRevision, message: t('page.restoredMessage', { n: rev }) }),
    onSuccess: async (restored) => {
      qc.setQueryData(keys.page(pageId), restored)
      setOpenRevision(null)
      toast(t('toast.restored'))
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.revisions(pageId) }),
        qc.invalidateQueries({ queryKey: keys.pages.any }),
        qc.invalidateQueries({ queryKey: keys.formulas.any }),
      ])
    },
  })
  return (
    <div className="flex flex-col gap-3">
      {restore.error && (
        <ErrorNote
          error={
            restore.error instanceof ApiError && restore.error.status === 409
              ? t('page.restoreConflict')
              : restore.error
          }
        />
      )}
      <ol className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
        {revisions.data?.map((r, i) => {
          const open = openRevision === r.revision
          const isCurrent = r.revision === p.revision
          return (
            <li
              key={r.id}
              className={`flex flex-col gap-3 px-5 py-4 ${i ? 'border-t border-line-soft' : ''}`}
            >
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                <span className="font-mono text-[13px] text-muted">r{r.revision}</span>
                <span className="min-w-0 flex-1 font-medium">
                  {r.message ?? r.title}
                  {isCurrent && (
                    <span className="ml-2 rounded-md bg-accent-soft px-2 py-0.5 align-middle text-xs font-semibold text-accent">
                      {t('page.current')}
                    </span>
                  )}
                </span>
                <span className="text-sm text-muted">
                  {timeAgo(r.createdAt)} · {r.authorName}
                </span>
                <button
                  type="button"
                  aria-expanded={open}
                  className={btn('ghost', 'sm')}
                  onClick={() => setOpenRevision(open ? null : r.revision)}
                >
                  {open ? t('page.hideChanges') : t('page.showChanges')}
                </button>
              </div>
              {open && (
                <div className="flex flex-col gap-3 rounded-[10px] border border-line-soft bg-surface-2 p-4">
                  <RevisionChanges pageId={p.id} rev={r.revision} />
                  {canEdit && !isCurrent && (
                    <div>
                      <button
                        type="button"
                        className={btn('secondary', 'sm')}
                        disabled={restore.isPending}
                        onClick={async () => {
                          const ok = await confirm({
                            title: t('page.confirmRestore', { n: r.revision }),
                            confirmLabel: t('page.restore'),
                          })
                          if (ok) restore.mutate({ rev: r.revision, baseRevision: p.revision })
                        }}
                      >
                        {restore.isPending && restore.variables?.rev === r.revision && <Spinner />}
                        {t('page.restore')}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
