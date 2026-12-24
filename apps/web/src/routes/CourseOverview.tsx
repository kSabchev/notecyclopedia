import {
  type CourseOverviewData,
  type Formula,
  type OverviewSummary,
  type SummaryScope,
  calculatorNotation,
  notationDifferences,
  summaryKey,
} from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { OriginalLink } from '../components/LectureLinks'
import { MathText } from '../components/MathText'
import { PinStar, StarToggle } from '../components/PinStar'
import { NotFoundScreen } from '../components/RouteStatus'
import { Tex } from '../components/Tex'
import { SkeletonPage, usePageTitle } from '../components/feedback'
import { Button, ErrorNote } from '../components/ui'
import { api } from '../lib/api'
import { formatCost } from '../lib/format'
import { useLectureExtras } from '../lib/lectures'
import { overviewAnchor as anchor } from '../lib/links'
import { keys } from '../lib/queryKeys'

/** How much the overview shows: the starred and pinned essentials, what an exam needs, or everything. */
export type OverviewLevel = 'minute' | 'exam' | 'full'
export interface OverviewSearch {
  level?: OverviewLevel
}

type Concept = CourseOverviewData['pages'][number]['concepts'][number] & {
  pageId: string
  pageTitle: string
}

/**
 * A course at a glance, assembled from the notes without AI (AI summaries only on request): lecture by lecture, the key concepts (headings, with the
 * first sentence under each), the key formulas, and the calculators with their notation. Printable as a formula sheet.
 */
export function CourseOverview() {
  const { t } = useTranslation()
  const { courseId } = useParams({ from: '/app/courses/$courseId/overview' })
  const search = useSearch({ from: '/app/courses/$courseId/overview' })
  const navigate = useNavigate({ from: '/courses/$courseId/overview' })
  const level: OverviewLevel = search.level ?? 'exam'
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const data = useQuery({
    queryKey: keys.overview.ofCourse(courseId),
    queryFn: () => api.overview.get(courseId),
  })
  const extras = useLectureExtras()
  const ai = useQuery({ queryKey: keys.aiStatus, queryFn: api.ai.status })
  const course = courses.data?.find((c) => c.id === courseId)
  usePageTitle(course ? t('overview.titleOf', { course: course.name }) : undefined)
  // A link to a lecture (from a plan) lands on it once the overview has loaded.
  const { hash } = useLocation()
  const ready = !!data.data && !!course && !extras.isPending
  useEffect(() => {
    if (ready && hash) document.getElementById(hash)?.scrollIntoView()
  }, [ready, hash])

  if (courses.isPending || data.isPending || extras.isPending) return <SkeletonPage />
  if (!course) return <NotFoundScreen />
  if (data.error)
    return (
      <div className="p-10">
        <ErrorNote error={data.error} />
      </div>
    )
  const overview = data.data as CourseOverviewData
  const differences = notationDifferences(overview.pages, extras.calculatorsOf(courseId))
  const canEdit = course.role !== 'viewer'
  // Editors may ask for a summary when AI is set up; everyone sees the ones made.
  const summary = (scope: SummaryScope) => (
    <SummaryBlock
      courseId={courseId}
      scope={scope}
      summary={overview.summaries[summaryKey(scope)]}
      canMake={canEdit && !!ai.data?.configured}
      brief={level === 'minute'}
    />
  )

  // Every lecture that has pages, calculators or an original, in order; pages without a lecture last.
  const numbers = new Set<number | null>(overview.pages.map((p) => p.lectureNumber))
  for (const c of extras.calculatorsOf(courseId)) numbers.add(c.lectureNumber)
  for (const f of extras.originalsOf(courseId)) if (f.lectureNumber !== null) numbers.add(f.lectureNumber)
  const lectures = [...numbers].sort((a, b) => (a === null ? 1 : b === null ? -1 : a - b))

  const lecture = (n: number | null) => {
    const pages = overview.pages.filter((p) => p.lectureNumber === n)
    const concepts: Concept[] = pages.flatMap((p) =>
      p.concepts.map((c) => ({ ...c, pageId: p.id, pageTitle: p.title })),
    )
    const formulas = overview.formulas.filter((f) => f.lectureNumber === n)
    const calculators =
      n === null
        ? extras.allCalculatorsOf(courseId).filter((c) => c.lectureNumber === null)
        : extras.calculatorsOf(courseId, n)
    // Starred first; then what the level shows.
    const shownConcepts = [
      ...concepts.filter((c) => c.starred),
      ...concepts.filter((c) => !c.starred && (level === 'full' || (level === 'exam' && c.level <= 2))),
    ]
    const shownFormulas = formulas.filter(
      (f) => f.pinned || level === 'full' || (level === 'exam' && !!f.label),
    )
    const unlabelled = formulas.filter((f) => !f.label)
    return { pages, concepts, formulas, calculators, shownConcepts, shownFormulas, unlabelled }
  }
  const nothingMarked =
    !overview.pages.some((p) => p.concepts.some((c) => c.starred)) && !overview.formulas.some((f) => f.pinned)

  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12 print:p-0">
      <header className="flex flex-col gap-3">
        <Link to="/courses/$courseId" params={{ courseId }} className="text-sm font-semibold" data-print-hide>
          ← {course.name}
        </Link>
        <h1 className="m-0 flex items-center gap-3 text-[30px] font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-[40px]">
          <span className="h-4 w-4 shrink-0 rounded" style={{ background: course.color }} data-print-hide />
          {/* A long course name breaks rather than running off a phone screen. */}
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {t('overview.titleOf', { course: course.name })}
          </span>
        </h1>
        <p className="m-0 max-w-3xl text-base text-muted" data-print-hide>
          {t('overview.intro')}
        </p>
        <div className="flex flex-wrap items-center gap-3" data-print-hide>
          <div
            role="radiogroup"
            aria-label={t('overview.level')}
            className="flex gap-1 rounded-[10px] bg-bg p-1"
          >
            {(['minute', 'exam', 'full'] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={level === l}
                onClick={() => navigate({ search: { level: l === 'exam' ? undefined : l }, replace: true })}
                className={`min-h-9 cursor-pointer rounded-lg border-0 px-3 text-sm font-semibold ${level === l ? 'bg-surface text-ink shadow-sm' : 'bg-transparent text-muted'}`}
              >
                {t(`overview.levels.${l}`)}
              </button>
            ))}
          </div>
          <span className="flex-1" />
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            {t('overview.print')}
          </Button>
        </div>
        {level === 'minute' && nothingMarked && (
          <p className="m-0 rounded-[10px] bg-ai-soft px-4 py-3 text-sm text-ai-text" data-print-hide>
            {t('overview.markHint')}
          </p>
        )}
      </header>

      {lectures.length === 0 ? (
        <p className="m-0 text-muted">{t('overview.empty')}</p>
      ) : (
        <>
          {differences.length > 0 && (
            <details data-print-hide className="rounded-xl border border-line bg-surface px-5">
              <summary className="cursor-pointer py-4 font-semibold">
                {t('overview.compare')} ({differences.length})
              </summary>
              <p className="mt-0 mb-4 text-sm text-muted">{t('overview.compareHelp')}</p>
              {differences.map(({ label, reason, uses }) => (
                <section
                  key={`${reason}:${label}`}
                  className="border-t border-line-soft py-4 [overflow-wrap:anywhere]"
                >
                  <h3 className="m-0 text-base font-semibold">
                    {label} · {t(`overview.differences.${reason}`)}
                  </h3>
                  <ul className="mb-0 mt-2 flex list-none flex-col gap-3 p-0 text-sm">
                    {uses.map((u) => (
                      <li key={`${u.id}:${u.nodeId}`} className="flex flex-col gap-1">
                        <div>
                          {t('page.lectureNumber', { n: u.lecture })} ·{' '}
                          {u.nodeId ? (
                            <Link to="/pages/$pageId" params={{ pageId: u.id }} hash={u.nodeId}>
                              {u.title}
                            </Link>
                          ) : (
                            <Link to="/calculators/$calcId" params={{ calcId: u.id }}>
                              {u.title}
                            </Link>
                          )}
                        </div>
                        {u.nodeId ? (
                          <MathText text={u.text} />
                        ) : (
                          <span>
                            {u.text}
                            {u.unit && <strong className="ml-2 font-mono">{u.unit}</strong>}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </details>
          )}
          {overview.pages.length > 0 && summary('course')}
          <nav aria-label={t('overview.startHere')} className="flex flex-col gap-2" data-print-hide>
            <h2 className="m-0 text-lg font-bold">{t('overview.startHere')}</h2>
            <ol className="m-0 flex flex-col gap-1 pl-5">
              {lectures.map((n) => {
                const l = lecture(n)
                return (
                  <li key={anchor(n)}>
                    <a href={`#${anchor(n)}`}>
                      {n === null ? t('overview.other') : t('page.lectureNumber', { n })}
                    </a>
                    <span className="text-sm text-muted">
                      {' '}
                      · {l.pages[0]?.title ?? ''}
                      {l.pages[0] ? ' · ' : ''}
                      {t('overview.counts', { concepts: l.concepts.length, formulas: l.formulas.length })}
                    </span>
                  </li>
                )
              })}
            </ol>
          </nav>

          {lectures.map((n) => {
            const l = lecture(n)
            const original = extras.original(courseId, n)
            const notation = calculatorNotation(l.calculators.map((c) => c.spec))
            const empty =
              !l.shownConcepts.length &&
              !l.shownFormulas.length &&
              (level === 'minute' || !l.calculators.length)
            return (
              <section
                key={anchor(n)}
                id={anchor(n)}
                aria-label={n === null ? t('overview.other') : t('page.lectureNumber', { n })}
                className="flex scroll-mt-6 flex-col gap-4 border-t border-line pt-6"
              >
                <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <h2 className="m-0 text-2xl font-bold">
                    {n === null ? t('overview.other') : t('page.lectureNumber', { n })}
                  </h2>
                  {original && <OriginalLink file={original} className="text-sm" />}
                </div>
                {level === 'full' && l.pages.length > 0 && (
                  <ul
                    className="m-0 flex flex-wrap gap-x-4 gap-y-1 p-0 text-sm"
                    aria-label={t('overview.pages')}
                  >
                    {l.pages.map((p) => (
                      <li key={p.id} className="list-none">
                        <Link to="/pages/$pageId" params={{ pageId: p.id }}>
                          {p.title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
                {l.pages.length > 0 && summary(n)}
                {empty && <p className="m-0 text-sm text-muted">{t('overview.nothingAtLevel')}</p>}

                {l.shownConcepts.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="m-0 text-sm font-bold uppercase tracking-[0.06em] text-muted">
                      {t('overview.concepts')}
                    </h3>
                    <ul className="m-0 flex list-none flex-col gap-2 p-0">
                      {l.shownConcepts.map((c) => (
                        <li key={`${c.pageId}:${c.nodeId}`} className="print-keep flex items-start gap-2">
                          <ConceptStar courseId={courseId} concept={c} />
                          <div className={`flex min-w-0 flex-col ${c.level > 2 ? 'pl-4' : ''}`}>
                            <Link
                              to="/pages/$pageId"
                              params={{ pageId: c.pageId }}
                              hash={c.nodeId}
                              className="font-semibold"
                            >
                              {c.text}
                            </Link>
                            {c.definition && <MathText text={c.definition} className="text-[15px]" />}
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {l.shownFormulas.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="m-0 text-sm font-bold uppercase tracking-[0.06em] text-muted">
                      {t('overview.formulas')}
                    </h3>
                    <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2">
                      {l.shownFormulas.map((f) => (
                        <FormulaItem key={f.id} formula={f} />
                      ))}
                    </ul>
                  </div>
                )}

                {canEdit && level !== 'minute' && l.unlabelled.length > 0 && (
                  <div
                    className="flex flex-col gap-1.5 rounded-[10px] border border-dashed border-line px-4 py-3 text-sm"
                    data-print-hide
                  >
                    <span>{t('overview.unlabelled', { count: l.unlabelled.length })}</span>
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {l.unlabelled.map((f) => (
                        <li key={f.id} className="flex flex-wrap items-center gap-3">
                          <Tex latex={f.latex} className="min-w-0 overflow-x-auto" />
                          <Link to="/pages/$pageId/edit" params={{ pageId: f.pageId }}>
                            {t('overview.addLabel', { page: f.pageTitle })}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {level !== 'minute' && l.calculators.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="m-0 text-sm font-bold uppercase tracking-[0.06em] text-muted">
                      {t('overview.calculators')}
                    </h3>
                    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0">
                      {l.calculators.map((c) => (
                        <li key={c.id}>
                          <Link to="/calculators/$calcId" params={{ calcId: c.id }}>
                            {c.name}
                          </Link>
                        </li>
                      ))}
                    </ul>
                    {notation.length > 0 && (
                      <table className="print-keep w-full max-w-2xl border-collapse text-sm">
                        <caption className="mb-1 text-left text-sm font-semibold">
                          {t('overview.notation')}
                        </caption>
                        <tbody>
                          {notation.map((entry) => (
                            <tr key={entry.symbol} className="border-t border-line-soft">
                              <td className="w-24 py-1 pr-3 font-mono font-semibold">{entry.symbol}</td>
                              <td className="py-1 pr-3">{entry.meaning}</td>
                              <td className="py-1 font-mono text-muted">{entry.unit ?? ''}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                )}
              </section>
            )
          })}
        </>
      )}
    </div>
  )
}

/** A formula with its label and description, and your pin. */
function FormulaItem({ formula }: { formula: Formula }) {
  return (
    <li className="print-keep flex min-w-0 flex-col gap-1 rounded-[12px] border border-line bg-surface px-4 py-3">
      <div className="flex items-start gap-2">
        <PinStar pageId={formula.pageId} nodeId={formula.nodeId} pinned={formula.pinned} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {formula.label && <span className="text-sm font-semibold">{formula.label}</span>}
          <Tex latex={formula.latex} display className="min-w-0 overflow-x-auto" />
          {formula.description && <span className="text-sm text-muted">{formula.description}</span>}
        </div>
      </div>
    </li>
  )
}

/** ☆ / ★: star a heading as a key concept, shown first (and in the one-minute view). */
function ConceptStar({ courseId, concept }: { courseId: string; concept: Concept }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const save = useMutation({
    mutationFn: (on: boolean) =>
      on
        ? api.overview.star(concept.pageId, concept.nodeId)
        : api.overview.unstar(concept.pageId, concept.nodeId),
    // Shown at once; put right by the refetch if saving fails.
    onMutate: (on) =>
      qc.setQueryData<CourseOverviewData>(keys.overview.ofCourse(courseId), (data) =>
        data
          ? {
              ...data,
              pages: data.pages.map((p) =>
                p.id !== concept.pageId
                  ? p
                  : {
                      ...p,
                      concepts: p.concepts.map((c) =>
                        c.nodeId === concept.nodeId ? { ...c, starred: on } : c,
                      ),
                    },
              ),
            }
          : data,
      ),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.overview.ofCourse(courseId) }),
  })
  return (
    <StarToggle
      on={concept.starred}
      label={
        concept.starred
          ? t('overview.unstar', { concept: concept.text })
          : t('overview.star', { concept: concept.text })
      }
      disabled={save.isPending}
      onToggle={() => save.mutate(!concept.starred)}
    />
  )
}

/**
 * An AI summary of the course or a lecture: the gist and the points to remember (the gist alone when `brief`), marked
 * as AI, with a button for editors to make it or, once the pages have changed, to update it. Never remade on its own.
 */
function SummaryBlock({
  courseId,
  scope,
  summary,
  canMake,
  brief,
}: {
  courseId: string
  scope: SummaryScope
  summary: OverviewSummary | undefined
  canMake: boolean
  brief: boolean
}) {
  const { t, i18n } = useTranslation()
  const qc = useQueryClient()
  const make = useMutation({
    mutationFn: () => api.overview.summarize(courseId, scope),
    onSuccess: (made) =>
      qc.setQueryData<CourseOverviewData>(keys.overview.ofCourse(courseId), (data) =>
        data ? { ...data, summaries: { ...data.summaries, [summaryKey(scope)]: made } } : data,
      ),
  })
  const course = scope === 'course'
  if (!summary && !canMake) return null
  const button = (label: string) => (
    <Button size="sm" variant="secondary" onClick={() => make.mutate()} busy={make.isPending} data-print-hide>
      {make.isPending ? t('overview.summary.making') : label}
    </Button>
  )
  if (!summary)
    return (
      <div className="flex flex-col items-start gap-2" data-print-hide>
        {button(course ? t('overview.summary.makeCourse') : t('overview.summary.make'))}
        {make.error && <ErrorNote error={make.error} />}
      </div>
    )
  const date = new Date(summary.createdAt).toLocaleDateString(i18n.language)
  return (
    <section
      aria-label={course ? t('overview.summary.course') : t('overview.summary.lecture')}
      className="print-keep flex max-w-3xl flex-col gap-2 rounded-[12px] bg-ai-soft px-4 py-3"
    >
      {course && <h2 className="m-0 text-lg font-bold">{t('overview.summary.course')}</h2>}
      <MathText text={summary.gist} className="font-semibold" />
      {!brief && (
        <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
          {summary.points.map((point) => (
            <li key={point}>
              <MathText text={point} />
            </li>
          ))}
        </ul>
      )}
      <span className="text-xs text-ai-text">
        {t('overview.summary.label', { date })}
        {summary.usage?.costUsd != null && (
          <span data-print-hide> · {formatCost(summary.usage.costUsd)}</span>
        )}
      </span>
      {summary.outdated && (
        <div className="flex flex-wrap items-center gap-3 text-sm" data-print-hide>
          <span>{t('overview.summary.outdated')}</span>
          {canMake && button(t('overview.summary.update'))}
        </div>
      )}
      {make.error && <ErrorNote error={make.error} />}
    </section>
  )
}
