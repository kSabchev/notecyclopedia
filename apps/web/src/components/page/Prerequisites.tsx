import { extractReferences, pageLink } from '@nc/doc'
import type { Page } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { keys } from '../../lib/queryKeys'

export function Prerequisites({ page }: { page: Page }) {
  const { t } = useTranslation()
  const links = new Map<string, string>()
  for (const { pageId, nodeId } of extractReferences(page.content)) {
    if (pageId !== page.id && !links.has(pageId)) links.set(pageId, pageLink(pageId, nodeId))
  }
  const targets = useQuery({
    queryKey: keys.prerequisites(page.id, page.updatedAt),
    queryFn: () => api.pages.prerequisites(page.id),
    enabled: links.size > 0,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })
  if (!targets.data?.length || targets.isError) return null
  const titles = new Map(targets.data.map(({ id, title }) => [id, title]))
  const visible = [...links].filter(([id]) => titles.has(id))
  if (!visible.length) return null
  return (
    <nav aria-labelledby="builds-on" className="mb-5 rounded-xl border border-line p-4 text-sm">
      <h2 id="builds-on" className="m-0 text-sm font-bold">
        {t('page.buildsOn')}
      </h2>
      <ul className="m-0 flex list-none flex-wrap gap-x-5 p-0">
        {visible.map(([id, href]) => (
          <li key={id} className="min-w-0">
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-block min-h-11 py-3 underline [overflow-wrap:anywhere]"
            >
              {titles.get(id)} <span aria-hidden="true">↗</span>
              <span className="sr-only"> {t('page.newTab')}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
}
