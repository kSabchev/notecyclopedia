import { bibliography } from '@nc/doc'
import { fileSlug } from '@nc/format'
import type { Page } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { downloadText } from '../../lib/download'
import { keys } from '../../lib/queryKeys'
import { Spinner } from '../feedback'
import { Button, ErrorNote } from '../ui'

export function Bibliography({ page, course }: { page: Page; course?: string }) {
  const { t } = useTranslation()
  const [copied, setCopied] = useState<string | null>(null)
  const files = useQuery({
    queryKey: keys.files.bibliography(page.id, page.revision),
    queryFn: () => api.pages.bibliography(page.id),
    gcTime: 0,
  })
  if (files.isPending)
    return (
      <div role="status" aria-label={t('page.bibliography')}>
        <Spinner />
      </div>
    )
  if (files.error) return <ErrorNote error={files.error} />
  if (!files.data.length) return null
  const context = [
    course,
    page.lectureNumber !== null && t('page.lectureNumber', { n: page.lectureNumber }),
    page.title,
  ]
    .filter(Boolean)
    .join(' · ')
  const { text, bibtex } = bibliography(files.data, context)
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(text)
    } catch {
      setCopied('')
    }
  }
  return (
    <section
      aria-labelledby="bibliography"
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-line bg-surface p-4"
    >
      <h2 id="bibliography" className="m-0 text-base font-semibold">
        {t('page.bibliography')}
      </h2>
      <p className="m-0 text-sm text-muted">{t('page.citeHelp')}</p>
      <textarea
        aria-labelledby="bibliography"
        readOnly
        value={text}
        rows={Math.min(10, files.data.length + 2)}
        className="w-full rounded-lg border border-line bg-bg p-3 text-sm [overflow-wrap:anywhere]"
        onFocus={(e) => e.target.select()}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={copy}>{t('page.copyList')}</Button>
        <Button
          onClick={() => downloadText(`${fileSlug(page.title, 'page')}.bib`, bibtex, 'application/x-bibtex')}
        >
          {t('page.bibtex')}
        </Button>
      </div>
      <span role="status" className="text-sm empty:hidden">
        {copied === text ? t('page.listCopied') : copied === '' ? t('page.manualCopy') : null}
      </span>
    </section>
  )
}
