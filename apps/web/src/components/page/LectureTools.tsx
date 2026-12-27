import type { Calculator } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useLectureExtras } from '../../lib/lectures'
import { keys } from '../../lib/queryKeys'

/** At most this many calculators in the bar; the rest are under Connected. */
const MAX_CALCULATORS = 2

const item =
  'flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-surface px-3 text-sm font-semibold text-ink no-underline hover:border-line-strong hover:bg-surface-2'

/**
 * The lecture's original, Practise and its calculators, kept at the top of the screen while the student reads, so
 * comparing with the slides or trying a problem never means scrolling away from the passage. Practise comes before the
 * calculators so that on a narrow screen what may scroll out of the bar is a calculator. Nothing shows when the page
 * has none of them. Practise is the one place that practises a lecture: saved questions and calculator problems.
 */
export function LectureTools({
  courseId,
  lectureNumber,
  pageId,
}: { courseId: string; lectureNumber: number | null; pageId: string }) {
  const { t } = useTranslation()
  const extras = useLectureExtras()
  const calculators = useQuery({
    queryKey: keys.calculators,
    queryFn: api.calculators.list,
    select: (rows: Calculator[]) =>
      rows.filter(
        (c) =>
          !c.archivedAt &&
          ((lectureNumber !== null && c.courseId === courseId && c.lectureNumber === lectureNumber) ||
            c.sourcePageId === pageId),
      ),
  })
  const original = extras.original(courseId, lectureNumber)
  const calcs = calculators.data ?? []
  if (!original && !calcs.length && lectureNumber === null) return null

  return (
    <nav
      aria-label={t('page.tools')}
      className="sticky top-[61px] z-30 -mx-6 flex gap-2 overflow-x-auto border-b border-line bg-bg/95 px-6 py-2 backdrop-blur md:top-0 md:-mx-3 md:rounded-b-xl md:px-3 print:hidden"
    >
      {lectureNumber !== null && (
        <span className="hidden shrink-0 items-center pr-1 text-xs font-semibold uppercase tracking-wide text-muted sm:flex">
          {t('page.lectureNumber', { n: lectureNumber })}
        </span>
      )}
      {original && (
        <a
          href={api.files.url(original.id, true)}
          target="_blank"
          rel="noreferrer"
          title={original.name}
          className={item}
        >
          {t('page.toolsOriginal')} <span aria-hidden="true">↗</span>
        </a>
      )}
      {lectureNumber !== null && (
        <Link to="/practise" search={{ courseId, lecture: lectureNumber }} className={item}>
          {t('page.toolsPractise')}
        </Link>
      )}
      {calcs.slice(0, MAX_CALCULATORS).map((c) => (
        <Link
          key={c.id}
          to="/calculators/$calcId"
          params={{ calcId: c.id }}
          title={c.name}
          className={`${item} max-w-[11rem]`}
        >
          <span className="truncate">{c.name}</span>
        </Link>
      ))}
      {calcs.length > MAX_CALCULATORS && (
        <span className="flex shrink-0 items-center text-xs text-muted">
          {t('page.toolsMore', { count: calcs.length - MAX_CALCULATORS })}
        </span>
      )}
    </nav>
  )
}
