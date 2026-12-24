import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { keys } from '../../lib/queryKeys'
import type { docHeadings } from '../DocView'
import { Eyebrow } from '../ui'

/** The pages that link to this page or to a term on it. */
export function ReferencedBy({
  pageId,
  headings,
}: { pageId: string; headings: ReturnType<typeof docHeadings> }) {
  const { t } = useTranslation()
  const references = useQuery({
    queryKey: keys.references(pageId),
    queryFn: () => api.pages.references(pageId),
  })
  if (!references.data?.length) return null
  return (
    <section aria-labelledby="h-refs" className="flex flex-col gap-2">
      <h2 id="h-refs" className="m-0 mb-1">
        <Eyebrow>{t('page.referencedBy')}</Eyebrow>
      </h2>
      {references.data?.map((r) => {
        const term = r.targetNodeId ? headings.find((h) => h.id === r.targetNodeId) : null
        return (
          <div key={`${r.sourcePageId}-${r.targetNodeId}`} className="flex flex-col text-sm">
            <Link to="/pages/$pageId" params={{ pageId: r.sourcePageId }} className="font-semibold">
              {r.sourceTitle}
            </Link>
            <span className="text-xs text-muted">
              {t(`editor.types.${r.sourceType}`)}
              {term && <> · {t('page.toTerm', { term: term.text })}</>}
            </span>
          </div>
        )
      })}
    </section>
  )
}
