import { AI_MODES, type AiMode, type PageSummary, type PageType, type ReadingPlace } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DailyQuestionCard } from '../components/DailyQuestionCard'
import { useToast } from '../components/FeedbackProvider'
import { FileDrop } from '../components/FileDrop'
import { CloseIcon, PlusIcon, SparkIcon, UploadIcon } from '../components/Icons'
import { CourseSetup } from '../components/NewCourse'
import { StudyPicks } from '../components/StudyPicks'
import { Tex } from '../components/Tex'
import { TodayRevision } from '../components/TodayRevision'
import { Skeleton, SkeletonCards, SkeletonList, usePageTitle } from '../components/feedback'
import { FileStatusLabel } from '../components/files/FileStatusLabel'
import { Empty, ErrorNote, FileBadge, SectionHeader, btn } from '../components/ui'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { PHONE_QUERY, useMediaQuery } from '../lib/media'
import { keys, studyKeys } from '../lib/queryKeys'

export const MODES: readonly AiMode[] = AI_MODES

/**
 * Home shows a few pages and uploads and asks for only those (3.5: the full lists were 100 pages and 200 uploads). The
 * calculators stay a full list: the library and a lecture's tools reuse it.
 */
const RECENT_PAGES = 6
const RECENT_FILES = 5

export function Home() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [mode, setMode] = useState<AiMode>('ask')
  const [q, setQ] = useState('')
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const pages = useQuery({ queryKey: keys.pages.recent, queryFn: () => api.pages.recent(RECENT_PAGES) })
  const pinned = useQuery({ queryKey: keys.formulas.pinned, queryFn: () => api.formulas(true) })
  const qc = useQueryClient()
  const toast = useToast()
  // On a phone, where you left off comes before the suggestions, so it is not a long scroll down.
  const phone = useMediaQuery(PHONE_QUERY)
  usePageTitle(t('nav.home'))
  // Unpinning is instant and can be undone: the card's × is easy to hit by mistake.
  const pin = (f: { pageId: string; nodeId: string | null }, on: boolean) =>
    api.pinFormula(f.pageId, f.nodeId ?? '', on)
  const unpin = useMutation({
    mutationFn: (f: { id: string; pageId: string; nodeId: string | null }) => pin(f, false),
    onMutate: (f) => {
      const before = qc.getQueryData<typeof pinned.data>(keys.formulas.pinned)
      qc.setQueryData(
        keys.formulas.pinned,
        before?.filter((x) => x.id !== f.id),
      )
      return { before }
    },
    onError: (_e, _f, context) => qc.setQueryData(keys.formulas.pinned, context?.before),
    onSuccess: (_r, f) =>
      toast(t('toast.unpinned'), {
        undo: () => pin(f, true).then(() => qc.invalidateQueries({ queryKey: keys.formulas.any })),
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: keys.formulas.any }),
  })
  const files = useQuery({
    queryKey: keys.files.recent,
    queryFn: () => api.files.list({ limit: String(RECENT_FILES) }),
  })
  const calcs = useQuery({
    queryKey: keys.calculators,
    queryFn: api.calculators.list,
    select: (rows) => rows.filter((c) => !c.archivedAt),
  })
  const courseOf = (id: string) => courses.data?.find((c) => c.id === id)
  const firstEditable = courses.data?.find((c) => c.role !== 'viewer')

  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-6 md:gap-10 md:px-12 md:pt-10">
      {/* On a phone the title is small and the subtitle goes, so Continue is on the first screen. */}
      <header className="flex flex-wrap items-end justify-between gap-4 md:gap-6">
        <div className="flex max-w-[640px] flex-col gap-2">
          <h1 className="m-0 text-[30px] font-extrabold leading-[1.05] tracking-[-0.025em] md:text-[44px]">
            {t('home.title')}
          </h1>
          <p className="m-0 hidden text-[17px] text-muted md:block">{t('home.subtitle')}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Link to="/files" className={btn('secondary')}>
            <UploadIcon />
            {t('home.upload')}
          </Link>
          <Link to="/pages/new" className={btn('primary')}>
            <PlusIcon />
            {t('home.newNote')}
          </Link>
        </div>
      </header>

      {courses.data && !firstEditable && <CourseSetup compact viewerOnly={courses.data.length > 0} />}
      <ErrorNote error={courses.error} />
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[2_1_520px] flex-col gap-10">
          {/* The next thing to do: the page you were reading, with today's revision beside it. */}
          <div className="flex flex-wrap items-start gap-4">
            <ContinueCard courseOf={courseOf} />
            <TodayRevision className="flex-[1_1_300px]" />
          </div>
          <DailyQuestionCard />
          {!phone && <StudyPicks quietWhenEmpty limit={3} />}
          <WhereWasI pages={pages.data} pagesError={pages.error} courseOf={courseOf} />
          {phone && <StudyPicks quietWhenEmpty limit={3} />}

          {/* Folded while there is nothing pinned: the formula index offers pinning. */}
          {pinned.data?.length !== 0 && (
            <section aria-labelledby="h-pinned" className="flex flex-col gap-4">
              <SectionHeader
                id="h-pinned"
                title={t('home.pinned')}
                action={<Link to="/formulas">{t('home.formulaIndex')}</Link>}
              />
              {pinned.isPending && <SkeletonCards count={3} />}
              <ErrorNote error={pinned.error ?? unpin.error} />
              {pinned.data?.length === 0 && <Empty>{t('home.noPinned')}</Empty>}
              {!!pinned.data?.length && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
                  {pinned.data.slice(0, 6).map((f) => (
                    <div
                      key={f.id}
                      className="graph-paper relative flex flex-col gap-2.5 rounded-[12px] border border-line bg-surface p-5"
                    >
                      <button
                        type="button"
                        aria-label={t('home.unpin', { name: f.description ?? f.pageTitle })}
                        title={t('formulas.unpin')}
                        onClick={() => unpin.mutate(f)}
                        className="absolute right-2 top-2 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-muted hover:bg-line-soft hover:text-ink"
                      >
                        <CloseIcon size={16} />
                      </button>
                      <Tex latex={f.latex} className="overflow-x-auto pr-8 text-[22px]" />
                      <span className="font-semibold">{f.description ?? f.pageTitle}</span>
                      <Link
                        to="/pages/$pageId"
                        params={{ pageId: f.pageId }}
                        className="text-sm font-semibold"
                      >
                        {f.pageTitle} →
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section aria-labelledby="h-files" className="flex flex-col gap-4">
            <SectionHeader
              id="h-files"
              title={t('home.recentFiles')}
              action={<Link to="/files">{t('home.manageFiles')}</Link>}
            />
            {files.isPending && <SkeletonList rows={3} />}
            <ErrorNote error={files.error} />
            {files.data?.length === 0 && <Empty>{t('files.none')}</Empty>}
            {!!files.data?.length && (
              <div className="flex flex-col rounded-[12px] border border-line bg-surface">
                {files.data.slice(0, RECENT_FILES).map((f, i) => (
                  <a
                    key={f.id}
                    href={api.files.url(f.id, true)}
                    target="_blank"
                    rel="noreferrer"
                    className={`flex items-center gap-4 px-5 py-3.5 text-ink no-underline hover:bg-surface-2 ${i ? 'border-t border-line' : ''}`}
                  >
                    <FileBadge name={f.name} />
                    <span className="min-w-0 flex-1 truncate font-medium">{f.name}</span>
                    <FileStatusLabel file={f} className="text-[13px] text-muted" />
                  </a>
                ))}
              </div>
            )}
          </section>
        </div>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          <section
            aria-labelledby="h-ask"
            className="flex flex-col gap-4 rounded-[14px] bg-inverse p-6 text-inverse-ink"
          >
            <div className="flex items-center gap-2.5">
              <SparkIcon className="text-ai-on-dark" size={20} />
              <h2 id="h-ask" className="m-0 text-lg font-bold">
                {t('home.ask')}
              </h2>
            </div>
            <div role="group" aria-label="Mode" className="flex flex-wrap gap-2">
              {MODES.map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={m === mode}
                  onClick={() => setMode(m)}
                  className={`min-h-10 cursor-pointer rounded-full px-3.5 text-sm font-semibold ${m === mode ? 'border border-ai-on-dark bg-ai-on-dark text-inverse' : 'border border-inverse-chip-line bg-transparent text-inverse-ink'}`}
                >
                  {t(`modes.${m}`)}
                </button>
              ))}
            </div>
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (q.trim()) navigate({ to: '/ai', search: { mode, q } })
              }}
            >
              <label htmlFor="ask-box" className="text-[13px] text-inverse-muted">
                {t(`modes.${mode}Hint`)}
              </label>
              <textarea
                id="ask-box"
                rows={4}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="box-border w-full resize-y rounded-[10px] border border-inverse-line bg-inverse-2 p-3.5 text-[15px] text-inverse-ink"
              />
              <button
                type="submit"
                className="min-h-11 cursor-pointer self-end rounded-[10px] bg-ai-on-dark px-5 font-bold text-inverse"
              >
                {t('home.run')}
              </button>
            </form>
          </section>

          <section
            aria-labelledby="h-calcs"
            className="flex flex-col gap-1 rounded-[14px] border border-line bg-surface p-5"
          >
            <div className="flex items-baseline justify-between pb-2">
              <h2 id="h-calcs" className="m-0 text-lg font-bold">
                {t('home.myCalcs')}
              </h2>
              <Link to="/calculators" className="text-sm font-semibold">
                {t('home.library')}
              </Link>
            </div>
            {calcs.isPending && <SkeletonList rows={3} />}
            <ErrorNote error={calcs.error} />
            {calcs.data?.length === 0 && <p className="m-0 text-sm text-muted">{t('calc.empty')}</p>}
            {calcs.data?.slice(0, 5).map((c) => (
              <Link
                key={c.id}
                to="/calculators/$calcId"
                params={{ calcId: c.id }}
                className="flex min-h-12 items-center justify-between gap-3 border-b border-line-soft px-1 text-ink no-underline last:border-0"
              >
                <span className="flex items-center gap-2 font-medium">
                  {c.name}
                  {c.origin === 'ai' && (
                    <span className="rounded-[5px] bg-ai-soft px-1.5 py-0.5 text-[11px] font-semibold text-ai-text">
                      {t('calc.aiMade')}
                    </span>
                  )}
                </span>
                <span className="font-mono text-xs text-muted">
                  {c.spec.inputs.length} in · {c.spec.outputs.length} out
                </span>
              </Link>
            ))}
          </section>

          {firstEditable && (
            <section aria-label={t('home.drop')}>
              <FileDrop courseId={firstEditable.id} />
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}

type CourseOf = (id: string) => { name: string; color: string } | undefined

/**
 * The page you opened last, at the top of Home: one tap back to where you were reading. The rest of the pages you
 * opened stay under *Where was I*. Nothing shows until you have opened a page.
 */
function ContinueCard({ courseOf }: { courseOf: CourseOf }) {
  const { t } = useTranslation()
  const where = useQuery({ queryKey: studyKeys.where, queryFn: api.study.where })
  // The placeholder takes the card's place and size, so nothing moves when it arrives.
  if (where.isPending)
    return (
      <div role="status" aria-busy="true" className="flex min-w-0 flex-[2_1_320px] flex-col gap-3">
        <span className="sr-only">{t('common.loading')}</span>
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-36 w-full rounded-[14px]" />
      </div>
    )
  const last = where.data?.viewed[0]
  if (!last) return null
  const c = courseOf(last.courseId)
  return (
    <section aria-labelledby="h-continue" className="flex min-w-0 flex-[2_1_320px] flex-col gap-3">
      <h2 id="h-continue" className="m-0 text-lg font-bold">
        {t('home.continue')}
      </h2>
      <Link
        to="/pages/$pageId"
        params={{ pageId: last.id }}
        hash={last.place?.headingId}
        className="flex flex-col gap-2.5 rounded-[14px] border border-line-strong bg-surface p-5 text-ink no-underline shadow-sm hover:border-accent"
      >
        <span className="flex items-center gap-2 text-[13px] text-muted">
          <span className="h-2 w-2 shrink-0 rounded-[2px]" style={{ background: c?.color }} />
          <span className="truncate">
            {c?.name} · {t(`editor.types.${last.type}`)}
          </span>
        </span>
        <span className="font-serif text-[26px] font-semibold leading-tight">{last.title}</span>
        <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="font-semibold text-accent">
            {last.place ? t('home.continueAt', { heading: last.place.title }) : t('home.continue')} →
          </span>
          <span className="text-[13px] text-muted">
            {t('home.opened', { when: timeAgo(last.visitedAt) })}
          </span>
        </span>
      </Link>
    </section>
  )
}

function PageCard({
  id,
  title,
  courseId,
  type,
  when,
  courseOf,
  place,
}: {
  id: string
  title: string
  courseId: string
  type: PageType
  when: string
  courseOf: CourseOf
  /** Where the student was reading: the card opens the page there. */
  place?: ReadingPlace | null
}) {
  const { t } = useTranslation()
  const c = courseOf(courseId)
  return (
    <Link
      to="/pages/$pageId"
      params={{ pageId: id }}
      hash={place?.headingId}
      className="flex flex-col gap-3 rounded-[12px] border border-line bg-surface p-5 text-ink no-underline hover:border-line-strong"
    >
      <span className="flex items-center gap-2 text-[13px] text-muted">
        <span className="h-2 w-2 rounded-[2px]" style={{ background: c?.color }} />
        {c?.name} · {t(`editor.types.${type}`)}
      </span>
      <span className="font-serif text-[21px] font-semibold leading-tight">{title}</span>
      {place && (
        <span className="text-sm font-semibold text-accent">
          {t('home.continueAt', { heading: place.title })}
        </span>
      )}
      <span className="text-[13px] text-muted">{when}</span>
    </Link>
  )
}

/**
 * Where you left off: pages you opened, your AI sessions, and the pages your questions were answered from. It
 * comes from your own activity, so it costs nothing. Until you have opened pages, recently edited ones show.
 */
function WhereWasI({
  pages,
  pagesError,
  courseOf,
}: { pages: PageSummary[] | undefined; pagesError: unknown; courseOf: CourseOf }) {
  const { t } = useTranslation()
  const where = useQuery({ queryKey: studyKeys.where, queryFn: api.study.where })
  // The page opened last is the Continue card at the top; the others are listed here.
  const viewed = where.data?.viewed.slice(1) ?? []
  const opened = !!where.data?.viewed.length
  const threads = where.data?.threads ?? []
  const topics = where.data?.topics ?? []
  const list = 'flex flex-col rounded-[12px] border border-line bg-surface'
  const row = 'flex min-h-12 items-center gap-3 px-4 py-2.5 text-ink no-underline hover:bg-surface-2'
  return (
    <section aria-labelledby="h-where" className="flex flex-col gap-4">
      <SectionHeader
        id="h-where"
        title={t('home.where')}
        action={<Link to="/wiki">{t('home.allPages')}</Link>}
      />
      {(!pages || where.isPending) && !pagesError && !where.error && <SkeletonCards count={3} />}
      <ErrorNote error={pagesError ?? where.error} />
      {pages?.length === 0 && <Empty>{t('home.empty')}</Empty>}
      <div
        role="list"
        aria-label={opened ? t('home.viewed') : t('home.continue')}
        className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-4 empty:hidden"
      >
        {opened
          ? viewed.map((v) => (
              <div role="listitem" key={v.id} className="flex flex-col">
                <PageCard
                  {...v}
                  when={t('home.opened', { when: timeAgo(v.visitedAt) })}
                  courseOf={courseOf}
                />
              </div>
            ))
          : pages?.slice(0, RECENT_PAGES).map((p) => (
              <div role="listitem" key={p.id} className="flex flex-col">
                <PageCard
                  {...p}
                  when={t('page.edited', { when: timeAgo(p.updatedAt) })}
                  courseOf={courseOf}
                />
              </div>
            ))}
      </div>
      {/* AI sessions and asked-about topics show only once there are some. */}
      {(!!threads.length || !!topics.length) && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {!!threads.length && (
            <section aria-labelledby="h-sessions" className="flex flex-col gap-2">
              <h3 id="h-sessions" className="m-0 text-[15px] font-bold">
                {t('home.sessions')}
              </h3>
              <div className={list}>
                {threads.map((th, i) => (
                  <Link
                    key={th.id}
                    to="/ai"
                    search={{ thread: th.id }}
                    className={`${row} ${i ? 'border-t border-line' : ''}`}
                  >
                    <span className="rounded-[5px] bg-ai-soft px-1.5 py-0.5 text-[11px] font-semibold text-ai-text">
                      {t(`modes.${th.mode}`)}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{th.title}</span>
                    <span className="text-xs text-muted">{timeAgo(th.updatedAt)}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
          {!!topics.length && (
            <section aria-labelledby="h-topics" className="flex flex-col gap-2">
              <h3 id="h-topics" className="m-0 text-[15px] font-bold">
                {t('home.topics')}
              </h3>
              <div className={list}>
                {topics.map((tp, i) => (
                  <Link
                    key={tp.pageId}
                    to="/pages/$pageId"
                    params={{ pageId: tp.pageId }}
                    className={`${row} ${i ? 'border-t border-line' : ''}`}
                  >
                    <span
                      className="h-2 w-2 shrink-0 rounded-[2px]"
                      style={{ background: courseOf(tp.courseId)?.color }}
                    />
                    <span className="min-w-0 flex-1 truncate font-medium">{tp.title}</span>
                    <span className="text-xs text-muted">{t('home.asked', { count: tp.questions })}</span>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </section>
  )
}
