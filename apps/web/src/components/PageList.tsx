import {
  type PageSummary,
  lectureGroups,
  moveWithinSection,
  pageSections,
  problemsPerLecture,
} from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { useLectureExtras } from '../lib/lectures'
import { keys } from '../lib/queryKeys'
import { OriginalLink } from './LectureLinks'
import { SkeletonList } from './feedback'
import { Empty, ErrorNote } from './ui'

export type Grouping = 'type' | 'lecture'
const GROUPING_KEY = 'nc.pageGrouping'

/** How the Wiki and course pages group pages, remembered in this browser. */
export function useGrouping() {
  const [grouping, setGrouping] = useState<Grouping>(() => {
    try {
      return localStorage.getItem(GROUPING_KEY) === 'lecture' ? 'lecture' : 'type'
    } catch {
      return 'type'
    }
  })
  const set = (next: Grouping) => {
    setGrouping(next)
    try {
      localStorage.setItem(GROUPING_KEY, next)
    } catch {
      // Not remembered (private window or blocked storage).
    }
  }
  return [grouping, set] as const
}

export function GroupingToggle({
  grouping,
  onChange,
}: { grouping: Grouping; onChange: (g: Grouping) => void }) {
  const { t } = useTranslation()
  return (
    <div
      role="group"
      aria-label={t('course.groupBy')}
      className="flex rounded-full border border-line-strong p-0.5"
    >
      {(['type', 'lecture'] as const).map((g) => (
        <button
          key={g}
          type="button"
          aria-pressed={grouping === g}
          onClick={() => onChange(g)}
          className={`min-h-9 cursor-pointer rounded-full border-0 px-3.5 text-sm font-semibold ${grouping === g ? 'bg-inverse text-inverse-ink' : 'bg-transparent text-ink'}`}
        >
          {t(g === 'type' ? 'course.byType' : 'course.byLecture')}
        </button>
      ))}
    </div>
  )
}

/**
 * A course's pages by lecture: each lecture with its original (slides or PDF), its pages (the lecture, theory,
 * notes, sources, then example problems) and its calculators; the pages not tied to a lecture last.
 */
function ByLecture({ courseId, pages }: { courseId: string; pages: PageSummary[] }) {
  const { t } = useTranslation()
  const extras = useLectureExtras()
  const groups = lectureGroups(pages)
  const calculators = extras.calculatorsOf(courseId)
  // A lecture with only an original or calculators so far still gets its group.
  const known = new Set(groups.map((g) => g.lectureNumber))
  for (const n of [
    ...extras.originalsOf(courseId).map((f) => f.lectureNumber),
    ...calculators.map((c) => c.lectureNumber),
  ])
    if (n !== null && !known.has(n)) {
      known.add(n)
      groups.push({ lectureNumber: n, pages: [] })
    }
  groups.sort(
    (a, b) => (a.lectureNumber ?? Number.POSITIVE_INFINITY) - (b.lectureNumber ?? Number.POSITIVE_INFINITY),
  )
  if (!groups.length) return <Empty>{t('home.empty')}</Empty>
  const row = 'flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-ink no-underline hover:bg-surface-2'
  const badge = 'rounded-md bg-line-soft px-2 py-0.5 text-xs font-semibold text-muted'
  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const label =
          g.lectureNumber === null ? t('course.noLecture') : t('page.lectureNumber', { n: g.lectureNumber })
        const original = extras.original(courseId, g.lectureNumber)
        const calcs = calculators.filter((c) => c.lectureNumber === g.lectureNumber)
        return (
          <section key={g.lectureNumber ?? 'none'} aria-label={label} className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-1">
              <h3 className="m-0 text-sm font-bold uppercase tracking-[0.06em] text-ink-2">{label}</h3>
              {original && <OriginalLink file={original} className="text-sm font-semibold" />}
            </div>
            {(g.pages.length > 0 || calcs.length > 0) && (
              <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
                {g.pages.map((p, i) => (
                  <li key={p.id} className={i ? 'border-t border-line-soft' : ''}>
                    <Link to="/pages/$pageId" params={{ pageId: p.id }} className={row}>
                      <span className={badge}>{t(`editor.types.${p.type}`)}</span>
                      <span className="min-w-0 flex-1 font-serif text-lg font-semibold">{p.title}</span>
                      <span className="text-[13px] text-muted">{timeAgo(p.updatedAt)}</span>
                    </Link>
                  </li>
                ))}
                {calcs.map((c, i) => (
                  <li key={c.id} className={g.pages.length || i ? 'border-t border-line-soft' : ''}>
                    <Link to="/calculators/$calcId" params={{ calcId: c.id }} className={row}>
                      <span className={badge}>{t('course.calculator')}</span>
                      <span className="min-w-0 flex-1 font-semibold">{c.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}

export function PageList({
  courseId,
  editing,
  grouping = 'type',
}: { courseId: string; editing: boolean; grouping?: Grouping }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const pages = useQuery({ queryKey: keys.pages.ofCourse(courseId), queryFn: () => api.pages.list(courseId) })
  const [draggedPageId, setDraggedPageId] = useState<string>()
  const reorder = useMutation({
    mutationFn: (pageIds: string[]) => api.pages.reorder(courseId, pageIds),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.pages.ofCourse(courseId) }),
  })
  // Pages move only within their section; the manual order is saved as the sections' order.
  const movePage = (pageId: string | undefined, to: number) => {
    const ids = pageId && pages.data ? moveWithinSection(pages.data, pageId, to) : null
    if (ids) reorder.mutate(ids)
  }
  if (pages.isPending) return <SkeletonList rows={3} />
  if (pages.error) return <ErrorNote error={pages.error} />
  if (grouping === 'lecture') return <ByLecture courseId={courseId} pages={pages.data} />
  if (pages.data.length === 0) return <Empty>{t('home.empty')}</Empty>
  const sections = pageSections(pages.data ?? [])
  const problems = problemsPerLecture(pages.data ?? [])
  return (
    <div className="flex flex-col gap-4">
      {sections.map((section) => (
        <details key={section.type} open className="group flex flex-col gap-2">
          <summary className="flex cursor-pointer list-none items-baseline gap-2 py-1 [&::-webkit-details-marker]:hidden">
            <span className="text-xs text-muted transition-transform group-open:rotate-90">▶</span>
            <h3 className="m-0 text-sm font-bold uppercase tracking-[0.06em] text-ink-2">
              {t(`page.sections.${section.type}`)}
            </h3>
            <span className="text-[13px] text-muted">{section.pages.length}</span>
          </summary>
          <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
            {section.pages.map((p, i) => {
              // Example problems are grouped under the lecture they practise.
              const lectureHeading =
                section.type === 'seminar' &&
                p.lectureNumber !== section.pages[i - 1]?.lectureNumber &&
                (p.lectureNumber !== null
                  ? t('page.practises', { n: p.lectureNumber })
                  : t('page.practisesNone'))
              const problemCount =
                section.type === 'lecture' && p.lectureNumber !== null
                  ? (problems.get(p.lectureNumber) ?? 0)
                  : 0
              return (
                <li
                  key={p.id}
                  draggable={editing && !reorder.isPending}
                  onDragStart={(event) => {
                    event.stopPropagation()
                    setDraggedPageId(p.id)
                  }}
                  onDragOver={(event) => {
                    if (editing) {
                      event.preventDefault()
                      event.stopPropagation()
                    }
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    movePage(draggedPageId, i)
                    setDraggedPageId(undefined)
                  }}
                  onDragEnd={(event) => {
                    event.stopPropagation()
                    setDraggedPageId(undefined)
                  }}
                  className={`${i ? 'border-t border-line-soft' : ''} ${editing ? 'cursor-move' : ''} ${draggedPageId === p.id ? 'opacity-50' : ''}`}
                >
                  {lectureHeading && (
                    <div className="bg-surface-2 px-5 py-1.5 text-xs font-semibold text-muted">
                      {lectureHeading}
                    </div>
                  )}
                  <div className="flex items-center">
                    <Link
                      to="/pages/$pageId"
                      params={{ pageId: p.id }}
                      className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-ink no-underline hover:bg-surface-2"
                    >
                      <span className="min-w-0 flex-1 font-serif text-lg font-semibold">
                        {section.type !== 'seminar' && p.lectureNumber !== null && (
                          <span className="mr-2 text-sm font-semibold text-muted">
                            {t('page.lectureNumber', { n: p.lectureNumber })}
                          </span>
                        )}
                        {p.title}
                      </span>
                      {problemCount > 0 && (
                        <span className="rounded-md bg-accent-soft px-2 py-0.5 text-xs font-semibold">
                          {t('page.problemCount', { count: problemCount })}
                        </span>
                      )}
                      {p.tags.map((tag) => (
                        <span key={tag} className="rounded-md bg-line-soft px-2 py-0.5 text-xs">
                          {tag}
                        </span>
                      ))}
                      <span className="text-[13px] text-muted">{timeAgo(p.updatedAt)}</span>
                    </Link>
                    {editing && (
                      <div className="flex shrink-0 gap-1 px-2">
                        <button
                          type="button"
                          aria-label={t('page.moveUp', { name: p.title })}
                          disabled={i === 0 || reorder.isPending}
                          onClick={() => movePage(p.id, i - 1)}
                          className="h-9 w-9 cursor-pointer rounded-lg text-ink hover:bg-line-soft disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          aria-label={t('page.moveDown', { name: p.title })}
                          disabled={i === section.pages.length - 1 || reorder.isPending}
                          onClick={() => movePage(p.id, i + 1)}
                          className="h-9 w-9 cursor-pointer rounded-lg text-ink hover:bg-line-soft disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          ↓
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
        </details>
      ))}
      <ErrorNote error={reorder.error} />
    </div>
  )
}
