import { pageMarkdown } from '@nc/doc'
import { fileSlug } from '@nc/format'
import type { ReadingPlace } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useLocation, useNavigate, useParams } from '@tanstack/react-router'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Connections } from '../components/Connections'
import { DocView, docHeadings } from '../components/DocView'
import { useConfirm, useToast } from '../components/FeedbackProvider'
import { FileDrop } from '../components/FileDrop'
import { FilePreview, isTextPreviewable } from '../components/FilePreview'
import { PenIcon, SparkIcon } from '../components/Icons'
import { LectureLabel, OriginalLink } from '../components/LectureLinks'
import { useRememberPage } from '../components/OfflineReader'
import { type HelpKind, type HelpTarget, SelectionHelp } from '../components/ReadingHelp'
import { SaveOffline } from '../components/SaveOffline'
import { loadKatex } from '../components/Tex'
import { SkeletonPage, Spinner, usePageTitle } from '../components/feedback'
import { FileStatusLabel } from '../components/files/FileStatusLabel'
import { Bibliography } from '../components/page/Bibliography'
import { LectureTools } from '../components/page/LectureTools'
import { MoveToCourse } from '../components/page/MoveToCourse'
import { PageHistory } from '../components/page/PageHistory'
import { Prerequisites } from '../components/page/Prerequisites'
import { ContinueReading, useTrackReadingPlace } from '../components/page/ReadingPlace'
import { ReferencedBy } from '../components/page/ReferencedBy'
import { usePresentation } from '../components/page/usePresentation'
import { ErrorNote, Eyebrow, FileBadge, btn } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { isNetworkFailure } from '../lib/connection'
import { downloadText } from '../lib/download'
import { timeAgo } from '../lib/format'
import { useLectureExtras } from '../lib/lectures'
import { forgetLesson } from '../lib/offlineLesson'
import { keys, studyKeys } from '../lib/queryKeys'

type Tab = 'read' | 'source' | 'history'

// The help panel (and the Markdown renderer for its answers) loads when a question is first asked.
const HelpPanel = lazy(() => import('../components/HelpPanel'))

// Lectures have formulas: fetch what draws them alongside the page, not after it.
void loadKatex()

export function PageView() {
  const { t } = useTranslation()
  const toast = useToast()
  const confirm = useConfirm()
  const { pageId } = useParams({ from: '/app/pages/$pageId' })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [tab, setTab] = useState<Tab>('read')
  const [openFile, setOpenFile] = useState<string | null>(null)
  /** A question about the page: what it is about, the question asked at once (if any), and a fresh id. */
  const [help, setHelp] = useState<{ target: HelpTarget; kind: HelpKind | null; id: number } | null>(null)
  const reading = useRef<HTMLDivElement>(null)
  const [printing, setPrinting] = useState(false)
  const printHandout = async () => {
    const root = reading.current
    if (!root) return
    setPrinting(true)
    try {
      // Include lazy figures below the fold. A broken image still has its caption.
      const figures = Array.from(root.querySelectorAll('img'), (image) => {
        image.loading = 'eager'
        return image.decode()
      })
      await Promise.allSettled([loadKatex(), document.fonts.ready, ...figures])
      if (root.isConnected) window.print()
    } finally {
      setPrinting(false)
    }
  }
  const openHelp = (target: HelpTarget, kind: HelpKind | null) =>
    setHelp((h) => ({ target, kind, id: (h?.id ?? 0) + 1 }))
  const remember = useRememberPage()
  const page = useQuery({ queryKey: keys.page(pageId), queryFn: () => api.pages.get(pageId), staleTime: 0 })
  const presentation = usePresentation(reading, page.isSuccess && tab === 'read' ? page.data.id : undefined)
  useEffect(() => {
    if (!page.isFetchedAfterMount || page.isFetching) return
    if (page.isSuccess && page.data.id === pageId) {
      const { id, title, content, courseId } = page.data
      remember(id, { id, title, content, courseId })
    } else if (page.error instanceof ApiError && [401, 403, 404].includes(page.error.status)) {
      remember(pageId, null)
      forgetLesson(pageId)
    }
  }, [pageId, page.isFetchedAfterMount, page.isFetching, page.isSuccess, page.data, page.error, remember])
  // Remember the visit for "Where was I" on the home page, once per page opened, and learn where the student was
  // reading, to offer to continue there.
  const visited = useRef<string | null>(null)
  const [lastPlace, setLastPlace] = useState<{ pageId: string; place: ReadingPlace | null } | null>(null)
  useEffect(() => {
    if (!page.data || visited.current === pageId) return
    visited.current = pageId
    api.pages
      .visit(pageId)
      .then(({ place }) => {
        setLastPlace({ pageId, place })
        return qc.invalidateQueries({ queryKey: studyKeys.where })
      })
      .catch(() => {})
  }, [page.data, pageId, qc])
  const place = lastPlace?.pageId === pageId ? lastPlace.place : undefined
  useTrackReadingPlace(
    pageId,
    reading,
    tab === 'read' && !presentation.active && place !== undefined,
    place === undefined ? undefined : (place?.headingId ?? null),
  )
  const extras = useLectureExtras()
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const hash = useLocation({ select: (l) => l.hash })
  // A link to a term (`#<heading id>`) scrolls to that heading and highlights it briefly.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run again once the page content has rendered
  useEffect(() => {
    if (!hash || tab !== 'read') return
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById(hash)
      if (!heading) return
      heading.scrollIntoView({ block: 'start' })
      heading.classList.add('term-flash')
      setTimeout(() => heading.classList.remove('term-flash'), 1600)
    })
    return () => cancelAnimationFrame(frame)
  }, [hash, tab, page.data?.content])
  const files = useQuery({
    queryKey: keys.files.ofPage(pageId),
    queryFn: () => api.files.list({ pageId }),
    refetchInterval: (q) =>
      q.state.data?.some((f) => f.status === 'uploaded' || f.status === 'processing') ? 2000 : false,
  })
  usePageTitle(page.data?.title)
  const remove = useMutation({
    mutationFn: () => api.pages.remove(pageId),
    onSuccess: () => {
      remember(pageId, null)
      forgetLesson(pageId)
      qc.invalidateQueries({ queryKey: keys.pages.any })
      toast(t('toast.deleted'))
      navigate({ to: '/wiki' })
    },
  })
  if (page.isPending) return <SkeletonPage />
  if (page.error) {
    const retryable =
      page.error instanceof ApiError
        ? page.error.status >= 500 || page.error.status === 408 || page.error.status === 429
        : isNetworkFailure(page.error)
    return (
      <div className="flex flex-col items-start gap-3 p-10">
        <ErrorNote error={page.error} />
        {retryable && (
          <button
            type="button"
            className={btn('secondary')}
            disabled={page.isFetching}
            onClick={() => page.refetch()}
          >
            {t('common.retry')}
          </button>
        )}
      </div>
    )
  }
  const p = page.data
  const downloadMarkdown = () => {
    const markdown = pageMarkdown(p, {
      origin: window.location.origin,
      imagePath: (id) => api.files.url(id, true),
      note: t('editor.note'),
      interactive: t('page.openInteractive'),
    })
    downloadText(`${fileSlug(p.title, 'page')}.md`, markdown, 'text/markdown')
  }
  const course = courses.data?.find((c) => c.id === p.courseId)
  const original = extras.original(p.courseId, p.lectureNumber)
  const canEdit = course && course.role !== 'viewer'
  const headings = docHeadings(p.content)
  const aiLink = (mode: 'summarize' | 'ask' | 'solve' | 'calculator', q: string) => ({
    to: '/ai' as const,
    search: { mode, q, pageId: p.id },
  })

  const tabs: Tab[] = ['read', 'source', 'history']
  return (
    <div
      data-handout={tab === 'read' ? '' : undefined}
      className="flex flex-wrap items-start gap-12 px-6 pb-18 pt-8 md:px-12"
    >
      <article className="flex min-w-0 max-w-[760px] flex-[3_1_520px] flex-col gap-6">
        <div data-handout-heading className="text-sm text-muted">
          {course && (
            <Link to="/courses/$courseId" params={{ courseId: course.id }} className="text-muted">
              {course.name}
            </Link>
          )}{' '}
          / {t(`editor.types.${p.type}`)}
        </div>
        <div data-handout-heading className="flex flex-col gap-3">
          {p.lectureNumber !== null && (
            <span className="flex flex-wrap items-baseline gap-x-3 text-sm font-semibold text-muted">
              <LectureLabel courseId={p.courseId} n={p.lectureNumber} className="text-muted" />
              {original && <OriginalLink file={original} className="print:hidden" />}
            </span>
          )}
          <h1 className="m-0 font-serif text-[46px] font-semibold leading-[1.08] tracking-[-0.015em]">
            {p.title}
          </h1>
          <div data-print-hide className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            <span>{t('page.edited', { when: timeAgo(p.updatedAt) })}</span>
            <span>{t('page.revision', { n: p.revision })}</span>
            {p.tags.map((tag) => (
              <span key={tag} className="rounded-md bg-line-soft px-2 text-ink">
                {tag}
              </span>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line">
          <div role="tablist" aria-label="Page view" className="flex gap-1">
            {tabs.map((id) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTab(id)}
                className={`-mb-px min-h-11 cursor-pointer border-b-2 px-3.5 text-[15px] ${tab === id ? 'border-ink font-bold text-ink' : 'border-transparent font-medium text-muted'}`}
              >
                {t(`page.${id}`)}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 pb-2">
            <Link
              {...aiLink('summarize', t('page.shortSummary'))}
              className={`${btn('ghost', 'sm')} bg-ai-soft text-ai-text`}
            >
              <SparkIcon size={16} />
              {t('page.summarize')}
            </Link>
            {canEdit && (
              <Link to="/pages/$pageId/edit" params={{ pageId: p.id }} className={btn('dark', 'sm')}>
                <PenIcon size={16} />
                {t('page.edit')}
              </Link>
            )}
            {tab === 'read' && (
              <button
                type="button"
                className={btn('secondary', 'sm')}
                disabled={printing}
                onClick={printHandout}
              >
                {printing && <Spinner />}
                {t('page.printHandout')}
              </button>
            )}
            {tab === 'read' && (
              <button type="button" className={btn('secondary', 'sm')} onClick={downloadMarkdown}>
                {t('page.downloadMarkdown')}
              </button>
            )}
            {tab === 'read' && (
              <button type="button" className={btn('secondary', 'sm')} onClick={presentation.start}>
                {t('page.present')}
              </button>
            )}
            {tab === 'read' && <SaveOffline key={p.id} id={p.id} />}
          </div>
        </div>

        {tab === 'read' && !presentation.active && (
          <LectureTools courseId={p.courseId} lectureNumber={p.lectureNumber} pageId={p.id} />
        )}
        {tab === 'read' && (
          <div ref={reading} data-handout-body className={presentation.active ? 'presentation' : undefined}>
            {presentation.active ? (
              <div className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-line bg-surface py-3">
                <h1 className="m-0 truncate font-serif text-2xl md:text-4xl">{p.title}</h1>
                <button
                  ref={presentation.exitButton}
                  type="button"
                  className={btn('secondary', 'sm')}
                  onClick={presentation.stop}
                >
                  {t('page.exitPresentation')}
                </button>
              </div>
            ) : (
              <Prerequisites page={p} />
            )}
            <DocView
              doc={p.content}
              pageId={p.id}
              onFormula={presentation.active ? undefined : (f) => openHelp({ type: 'formula', ...f }, null)}
            />
            {!presentation.active && <SelectionHelp container={reading} onAsk={openHelp} />}
          </div>
        )}
        {/* A link to a heading says where to read; otherwise offer to continue where the student left off. */}
        {tab === 'read' && !presentation.active && !hash && place && (
          <ContinueReading
            key={`${pageId}:${place.headingId}`}
            place={place}
            root={reading}
            onGo={(heading) => {
              heading.scrollIntoView({ block: 'start' })
              heading.classList.add('term-flash')
              setTimeout(() => heading.classList.remove('term-flash'), 1600)
            }}
          />
        )}
        {help && (
          <Suspense fallback={null}>
            <HelpPanel
              page={{ id: p.id, title: p.title, content: p.content }}
              target={help.target}
              initialKind={help.kind}
              requestId={help.id}
              canEdit={!!canEdit}
              onClose={() => setHelp(null)}
            />
          </Suspense>
        )}

        {tab === 'source' && (
          <div className="flex flex-col gap-3">
            <Bibliography key={p.id} page={p} course={course?.name} />
            {files.data?.length === 0 && <p className="m-0 text-muted">{t('page.noFiles')}</p>}
            {files.data?.map((f) => (
              <div
                key={f.id}
                className="flex flex-wrap items-center gap-3 rounded-[10px] border border-line bg-surface px-4 py-3"
              >
                <FileBadge name={f.name} />
                <button
                  type="button"
                  className="min-h-11 flex-1 cursor-pointer text-left font-semibold"
                  onClick={() => setOpenFile(openFile === f.id ? null : f.id)}
                >
                  {f.name}
                </button>
                <FileStatusLabel file={f} />
                <a href={api.files.url(f.id)} className="text-sm font-semibold">
                  {t('files.download')}
                </a>
              </div>
            ))}
            {openFile && files.data?.find((f) => f.id === openFile)?.mime === 'application/pdf' && (
              <iframe
                title="PDF"
                src={api.files.url(openFile, true)}
                className="h-[80vh] w-full rounded-[12px] border border-line bg-surface"
              />
            )}
            {openFile && files.data?.find((f) => f.id === openFile)?.mime.startsWith('image/') && (
              <img
                alt=""
                src={api.files.url(openFile, true)}
                className="max-w-full rounded-[12px] border border-line"
              />
            )}
            {(() => {
              const opened = files.data?.find((f) => f.id === openFile)
              return opened && isTextPreviewable(opened.name) ? <FilePreview file={opened} /> : null
            })()}
            {canEdit && <FileDrop courseId={p.courseId} pageId={p.id} compact />}
          </div>
        )}

        {tab === 'history' && <PageHistory page={p} canEdit={!!canEdit} />}

        {canEdit && tab === 'read' && (
          <div className="border-t border-line-soft pt-6">
            <button
              type="button"
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-danger underline"
              disabled={remove.isPending}
              onClick={async () => {
                const ok = await confirm({
                  title: t('page.confirmDelete'),
                  confirmLabel: t('page.delete'),
                  danger: true,
                })
                if (ok) remove.mutate()
              }}
            >
              {remove.isPending && <Spinner />}
              {t('page.delete')}
            </button>
          </div>
        )}

        {canEdit && <MoveToCourse page={p} />}
      </article>

      <aside className="flex min-w-0 flex-[1_1_260px] flex-col gap-7 pt-10">
        {headings.length > 0 && (
          <nav aria-labelledby="h-toc" className="flex flex-col gap-2">
            <h2 id="h-toc" className="m-0 mb-1">
              <Eyebrow>{t('page.onThisPage')}</Eyebrow>
            </h2>
            {headings.map((h) =>
              h.id ? (
                <Link
                  key={h.index}
                  to="/pages/$pageId"
                  params={{ pageId: p.id }}
                  hash={h.id}
                  className={`text-sm text-ink no-underline hover:underline ${h.level === 3 ? 'pl-3 text-muted' : ''}`}
                >
                  {h.text}
                </Link>
              ) : (
                <span key={h.index} className={`text-sm ${h.level === 3 ? 'pl-3 text-muted' : ''}`}>
                  {h.text}
                </span>
              ),
            )}
          </nav>
        )}
        <Connections courseId={p.courseId} lectureNumber={p.lectureNumber} pageId={p.id} />
        <ReferencedBy pageId={p.id} headings={headings} />
        <section
          aria-labelledby="h-ai"
          className="flex flex-col gap-2 rounded-[12px] bg-inverse p-4.5 text-inverse-ink"
        >
          <h2 id="h-ai" className="m-0 mb-1.5 flex items-center gap-2 text-[15px] font-bold">
            <SparkIcon size={16} className="text-ai-on-dark" />
            {t('page.aiOnPage')}
          </h2>
          {(
            [
              ['summarize', 'page.shortSummary'],
              ['ask', 'page.explain'],
              ['solve', 'page.practice'],
              ['calculator', 'page.buildCalcs'],
            ] as const
          ).map(([mode, key]) => (
            <Link
              key={key}
              {...aiLink(mode, t(key))}
              className="flex min-h-10 items-center rounded-lg bg-inverse-2 px-3 text-sm text-inverse-ink no-underline hover:text-inverse-ink hover:brightness-125"
            >
              {t(key)}
            </Link>
          ))}
          {p.aiVisible && (
            <Link
              to="/ai"
              search={{ mode: 'check', pageId: p.id }}
              className="flex min-h-10 items-center rounded-lg bg-inverse-2 px-3 text-sm text-inverse-ink no-underline hover:text-inverse-ink hover:brightness-125"
            >
              {t('modes.check')}
            </Link>
          )}
          {canEdit && (
            <Link
              to="/pages/$pageId/review"
              params={{ pageId: p.id }}
              className="flex min-h-10 items-center rounded-lg bg-inverse-2 px-3 text-sm text-inverse-ink no-underline hover:text-inverse-ink hover:brightness-125"
            >
              {t('page.reviewPolish')}
            </Link>
          )}
        </section>
        <section aria-labelledby="h-files" className="flex flex-col gap-2.5">
          <h2 id="h-files" className="m-0">
            <Eyebrow>{t('page.files')}</Eyebrow>
          </h2>
          {files.data?.map((f) => (
            <a
              key={f.id}
              href={api.files.url(f.id, true)}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-11 items-center gap-2.5 rounded-[10px] border border-line bg-surface px-3 text-sm text-ink no-underline"
            >
              <FileBadge name={f.name} />
              <span className="truncate">{f.name}</span>
            </a>
          ))}
          {canEdit && (
            <button
              type="button"
              className="cursor-pointer self-start text-sm font-semibold text-accent"
              onClick={() => setTab('source')}
            >
              {t('page.attach')}
            </button>
          )}
        </section>
      </aside>
    </div>
  )
}
