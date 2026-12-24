import { type DocBlock, type DocJSON, INTRO_SECTION, docSections, reviewFits } from '@nc/doc'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams } from '@tanstack/react-router'
import { EditorContent, useEditor } from '@tiptap/react'
import type { TFunction } from 'i18next'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DocView } from '../components/DocView'
import { EditorToolbar } from '../components/EditorToolbar'
import { useConfirm } from '../components/FeedbackProvider'
import { forEditor, fromEditor } from '../components/editor-doc'
import { editorExtensions } from '../components/extensions'
import { KeptResult, SkeletonPage, Spinner, usePageTitle } from '../components/feedback'
import { ErrorNote, btn } from '../components/ui'
import { useAlignedScroll } from '../lib/aligned-scroll'
import { api } from '../lib/api'
import { keys } from '../lib/queryKeys'

type ReviewResult = Awaited<ReturnType<typeof api.ai.reviewPage>>

export function PageReview() {
  const { t } = useTranslation()
  usePageTitle(t('page.reviewTitle'))
  const { pageId } = useParams({ from: '/app/pages/$pageId/review' })
  const page = useQuery({ queryKey: keys.page(pageId), queryFn: () => api.pages.get(pageId) })
  const review = useMutation({
    mutationFn: ({ sections, fresh }: { sections?: string[]; fresh?: boolean } = {}) =>
      api.ai.reviewPage(pageId, sections, fresh),
  })
  const choices = useMemo(() => (page.data ? reviewChoices(page.data.content, t) : []), [page.data, t])
  // What is ticked: the whole page, or some sections. Until the reader chooses, the whole page when it fits.
  const [picked, setPicked] = useState<string[] | null>(null)
  const ticked = picked ?? (choices[0]?.fits ? [WHOLE] : [])
  /** A section inside a ticked section is already part of it. */
  const coveredBy = (c: (typeof choices)[number]) => ticked.includes(c.parent ?? '')
  const toggle = (id: string, on: boolean) => {
    if (id === WHOLE) return setPicked(on ? [WHOLE] : [])
    const rest = ticked.filter((x) => x !== WHOLE && x !== id)
    setPicked(on ? [...rest, id] : rest)
  }
  const sections = ticked.filter((id) => id !== WHOLE)
  const names = (ids: { id: string; title: string }[]) =>
    ids
      .map((s) => (s.id === INTRO_SECTION ? t('page.reviewIntro') : `“${s.title || t('common.untitled')}”`))
      .join(', ')
  const started = useRef(false)

  // A page without headings has only one choice: review it at once, as before.
  useEffect(() => {
    if (started.current || choices.length !== 1) return
    started.current = true
    review.mutate({})
  }, [choices, review])

  if (page.isPending) return <SkeletonPage />
  if (page.error)
    return (
      <div className="mx-auto w-full max-w-[1000px] px-6 py-10">
        <ErrorNote error={page.error} />
      </div>
    )
  if (review.isPending)
    return (
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-4 px-6 py-10">
        <p role="status" className="m-0 flex items-center gap-2.5 text-muted">
          <Spinner />
          {review.variables?.sections
            ? t('page.reviewPreparingSection', {
                sections: names(
                  choices
                    .filter((c) => review.variables?.sections?.includes(c.id))
                    .map((c) => ({ id: c.id, title: c.label })),
                ),
              })
            : t('page.reviewPreparing')}
        </p>
      </div>
    )
  if (review.isSuccess)
    return (
      <ReviewDraft
        result={review.data}
        names={names}
        onRenew={() => review.mutate({ sections: review.variables?.sections, fresh: true })}
      />
    )

  const back = (
    <Link to="/pages/$pageId" params={{ pageId }} className={btn('secondary', 'sm')}>
      {t('page.reviewBack')}
    </Link>
  )
  if (review.isError && choices.length <= 1)
    return (
      <div className="mx-auto flex w-full max-w-[1000px] flex-col gap-5 px-6 py-10">
        <ErrorNote error={review.error} />
        <div>{back}</div>
      </div>
    )

  // Choose the whole page or one or more sections; after an error (such as a part too long), choose again.
  return (
    <main className="mx-auto flex w-full max-w-[720px] flex-col gap-5 px-6 py-10">
      <header className="flex flex-col gap-1">
        <h1 className="m-0 font-serif text-3xl font-semibold">{t('page.reviewChoose')}</h1>
        <p className="m-0 text-sm text-muted">{t('page.reviewChooseHint')}</p>
      </header>
      <ErrorNote error={review.error} />
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault()
          if (ticked.includes(WHOLE)) review.mutate({})
          else if (sections.length) review.mutate({ sections })
        }}
      >
        <fieldset className="m-0 flex flex-col gap-1 rounded-[12px] border border-line bg-surface p-3">
          <legend className="sr-only">{t('page.reviewChoose')}</legend>
          {choices.map((c) => {
            const covered = coveredBy(c)
            return (
              <label
                key={c.id}
                className={`flex min-h-11 items-center gap-3 rounded-[8px] px-3 ${covered ? 'text-muted' : 'cursor-pointer hover:bg-surface-2'} ${c.level === 3 ? 'pl-9' : ''}`}
              >
                <input
                  type="checkbox"
                  className="h-[18px] w-[18px] accent-accent"
                  checked={covered || ticked.includes(c.id)}
                  disabled={covered}
                  onChange={(e) => toggle(c.id, e.target.checked)}
                />
                <span className={`flex-1 ${c.id === WHOLE ? 'font-semibold' : ''}`}>{c.label}</span>
                {covered ? (
                  <span className="text-xs text-muted">{t('page.reviewIncluded')}</span>
                ) : (
                  !c.fits && <span className="text-xs text-muted">{t('page.reviewTooLong')}</span>
                )}
              </label>
            )
          })}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={btn('ai')} disabled={!ticked.length}>
            {review.isError ? t('page.reviewOther') : t('page.reviewStart')}
          </button>
          {back}
        </div>
      </form>
    </main>
  )
}

/** The whole page in the review choices. */
const WHOLE = 'page'

/**
 * What can be reviewed: the whole page, then each section (with the section it sits in, if any), each marked if it is
 * probably too long for one review.
 */
function reviewChoices(content: DocJSON, t: TFunction) {
  const blocks = (content.content ?? []) as DocBlock[]
  const sections = docSections(content)
  return [
    { id: WHOLE, label: t('page.reviewWhole'), level: 0, fits: reviewFits(blocks), parent: null },
    ...sections.map((s) => ({
      id: s.id,
      label: s.id === INTRO_SECTION ? t('page.reviewIntro') : s.title || t('common.untitled'),
      level: s.level,
      fits: reviewFits(blocks.slice(s.start, s.end)),
      parent:
        sections.find(
          (o) => o !== s && o.start <= s.start && s.end <= o.end && o.end - o.start > s.end - s.start,
        )?.id ?? null,
    })),
  ]
}

/** The proposed version opens in an editor, so the user can adjust the AI draft before accepting it. */
function ReviewDraft({
  result,
  names,
  onRenew,
}: {
  result: ReviewResult
  names: (sections: { id: string; title: string }[]) => string
  /** Review again, spending credits, instead of the kept review. */
  onRenew: () => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const { page, review: draft } = result
  const [edited, setEdited] = useState(false)
  const originalPane = useRef<HTMLDivElement>(null)
  const proposedPane = useRef<HTMLDivElement>(null)
  // After a review of chosen sections, both sides open at the first of them.
  const first = draft.sections?.[0]?.id
  useAlignedScroll(originalPane, proposedPane, first === INTRO_SECTION ? undefined : first)
  const editor = useEditor({
    extensions: editorExtensions,
    content: forEditor(draft.content),
    immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': t('page.reviewProposed'), class: 'min-h-[30vh]' } },
    onUpdate: () => setEdited(true),
  })

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (edited) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [edited])

  const accept = useMutation({
    mutationFn: () =>
      api.pages.update(page.id, {
        title: page.title,
        type: page.type,
        lectureNumber: page.lectureNumber,
        tags: page.tags,
        aiVisible: page.aiVisible,
        content: {
          ...(editor ? fromEditor(editor) : draft.content),
          mistakeNote: page.content.mistakeNote,
        } as DocJSON,
        baseRevision: page.revision,
        message: t('page.aiReviewRevisionMessage'),
      }),
    onSuccess: async (saved) => {
      setEdited(false)
      qc.setQueryData(keys.page(saved.id), saved)
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.pages.any }),
        qc.invalidateQueries({ queryKey: keys.formulas.any }),
      ])
      await navigate({ to: '/pages/$pageId', params: { pageId: saved.id } })
    },
  })

  return (
    <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-6 py-8 md:px-10">
      <header className="flex flex-wrap items-center gap-3 border-b border-line pb-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="m-0 font-serif text-3xl font-semibold">{t('page.reviewTitle')}</h1>
          <p className="m-0 text-sm text-muted">
            {draft.sections
              ? t('page.reviewReadySection', { title: page.title, sections: names(draft.sections) })
              : t('page.reviewReady', { title: page.title })}
          </p>
          <KeptResult
            at={result.rememberedAt}
            onRenew={async () => {
              if (!edited || (await confirm({ title: t('page.reviewLeave'), danger: true }))) onRenew()
            }}
          />
        </div>
        <Link
          to="/pages/$pageId"
          params={{ pageId: page.id }}
          className={btn('secondary', 'sm')}
          onClick={async (e) => {
            if (!edited) return
            e.preventDefault()
            if (await confirm({ title: t('page.reviewLeave'), danger: true }))
              navigate({ to: '/pages/$pageId', params: { pageId: page.id } })
          }}
        >
          {t('page.reviewDiscard')}
        </Link>
        <button
          type="button"
          className={btn('primary', 'sm')}
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          {accept.isPending && <Spinner />}
          {accept.isPending ? t('page.reviewSaving') : t('page.reviewAccept')}
        </button>
      </header>

      <p className="m-0 rounded-[10px] bg-ai-soft px-4 py-3 text-sm text-ai-text">
        {t('page.reviewNotSaved')}
      </p>

      <section className="flex flex-col gap-3">
        <h2 className="m-0 text-lg font-bold">{t('page.reviewFindings')}</h2>
        {draft.findings.length > 0 ? (
          <ul className="m-0 flex list-disc flex-col gap-2 rounded-[12px] border border-line bg-surface p-5 pl-10">
            {draft.findings.map((finding, index) => (
              <li key={`${index}-${finding}`}>{finding}</li>
            ))}
          </ul>
        ) : (
          <p className="m-0 rounded-[12px] border border-line bg-surface p-5 text-sm text-muted">
            {t('page.reviewNoFindings')}
          </p>
        )}
      </section>

      {/* Two columns sharing three rows (heading, toolbar, pane), so both panes start at the same height; they
          scroll together, heading by heading. */}
      <div className="grid gap-5 lg:grid-cols-2 lg:grid-rows-[auto_auto_1fr] lg:gap-y-0">
        <section
          aria-label={t('page.reviewOriginal')}
          className="min-w-0 overflow-clip rounded-[12px] border border-line bg-surface lg:row-span-3 lg:grid lg:grid-rows-subgrid"
        >
          <div className="px-5 pt-5">
            <h2 className="m-0 text-lg font-bold">{t('page.reviewOriginal')}</h2>
            <p className="m-0 text-sm text-muted">{t('page.reviewReadOnly')}</p>
          </div>
          <div className="mt-4 border-b border-line" />
          <div
            ref={originalPane}
            data-testid="review-original"
            className="px-5 pb-5 pt-4 lg:h-[70vh] lg:overflow-y-auto lg:pb-[40vh]"
          >
            <DocView doc={page.content} />
          </div>
        </section>
        <section
          aria-label={t('page.reviewProposed')}
          className="min-w-0 overflow-clip rounded-[12px] border-2 border-ai bg-surface lg:row-span-3 lg:grid lg:grid-rows-subgrid"
        >
          <div className="flex flex-wrap items-center gap-3 px-5 pt-5">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="m-0 text-lg font-bold text-ai-text">
                {t('page.reviewProposed')}
                {edited && (
                  <span className="ml-2 rounded-md bg-ai-soft px-2 py-0.5 align-middle text-xs font-semibold">
                    {t('page.reviewEdited')}
                  </span>
                )}
              </h2>
              <p className="m-0 text-sm text-muted">{t('page.reviewEditable')}</p>
            </div>
            {edited && (
              <button
                type="button"
                className={btn('ghost', 'sm')}
                onClick={() => {
                  editor?.commands.setContent(forEditor(draft.content))
                  setEdited(false)
                }}
              >
                {t('page.reviewReset')}
              </button>
            )}
          </div>
          <div className="mt-4">
            {editor && <EditorToolbar editor={editor} courseId={page.courseId} pageId={page.id} />}
          </div>
          <div
            ref={proposedPane}
            data-testid="review-proposed"
            className="px-5 pb-5 pt-4 lg:h-[70vh] lg:overflow-y-auto lg:pb-[40vh]"
          >
            <EditorContent editor={editor} className="prose-nc" />
          </div>
        </section>
      </div>
      <ErrorNote error={accept.error} />
    </main>
  )
}
