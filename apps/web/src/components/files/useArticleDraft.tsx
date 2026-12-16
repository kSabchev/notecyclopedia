import type { FileAsset } from '@nc/shared'
import { useMutation } from '@tanstack/react-query'
import { Suspense, lazy, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { type ArticleDraft, type ArticlePlan, type Kept, api } from '../../lib/api'
import { SkeletonList } from '../feedback'
import { ArticleSetupDialog } from './ArticleSetupDialog'

// The editor (about 410 kB) loads only when an article draft is opened.
const ArticleDraftEditor = lazy(() => import('./ArticleDraftEditor'))

const MAX_TAGS = 20

/** The text of the headings in a draft, so the next part continues after them. */
export function draftHeadings(draft: ArticleDraft): string[] {
  return (draft.content.content ?? []).flatMap((node) => {
    const n = node as { type?: string; content?: { text?: string }[] }
    if (n.type !== 'heading') return []
    const text = (n.content ?? []).map((c) => c.text ?? '').join('')
    return text ? [text] : []
  })
}

/** One draft from the parts of a long upload: the first part's title, every part's blocks, and their tags. */
export function joinDrafts([first, ...rest]: [
  Kept<ArticleDraft>,
  ...Kept<ArticleDraft>[],
]): Kept<ArticleDraft> {
  const parts = [first, ...rest]
  return {
    title: first.title,
    tags: [...new Set(parts.flatMap((p) => p.tags))].slice(0, MAX_TAGS),
    content: { type: 'doc', content: parts.flatMap((p) => p.content.content ?? []) },
    rememberedAt: first.rememberedAt,
  }
}

type Run = { file: FileAsset; fresh?: boolean; pages: string; parts: number }

/**
 * Turning an upload into a wiki article: `start(file)` drafts it with AI, and `editor` is then the draft to review
 * and save, shown in place of the screen. Shared by Uploads and the lecture cards, which also show `dialog`.
 *
 * A PDF first asks which pages to draft (all by default), and any file long enough to take several requests first
 * says how many parts and about what they cost: nothing is sent to AI until the user drafts. The parts are drafted
 * one by one and joined. Parts already drafted are remembered by the server for a while, so after a failed part a
 * retry pays only for the rest.
 */
export function useArticleDraft() {
  const { t } = useTranslation()
  const [open, setOpen] = useState<{ file: FileAsset; draft: Kept<ArticleDraft>; version: number }>()
  const [setup, setSetup] = useState<{ file: FileAsset; fresh?: boolean; plan: ArticlePlan }>()
  const [progress, setProgress] = useState<{ done: number; total: number }>()

  const run = useMutation({
    mutationFn: async ({ file, fresh, pages: chosen, parts }: Run) => {
      // Blank is every page: sent as no choice at all.
      const pages = chosen || undefined
      if (parts === 1) return api.files.articleDraft(file.id, fresh, { pages })
      const drafts: Kept<ArticleDraft>[] = []
      try {
        for (let part = 0; part < parts; part++) {
          setProgress({ done: part, total: parts })
          const earlierHeadings = drafts.flatMap(draftHeadings)
          drafts.push(await api.files.articleDraft(file.id, fresh, { pages, part, earlierHeadings }))
        }
      } finally {
        setProgress(undefined)
      }
      const [first, ...rest] = drafts
      if (!first) throw new Error('No parts were drafted')
      return joinDrafts([first, ...rest])
    },
    onSuccess: (draft, { file }) => setOpen((d) => ({ file, draft, version: (d?.version ?? 0) + 1 })),
  })
  // The plan comes first, without AI: it decides whether to ask before drafting.
  const prepare = useMutation({
    mutationFn: async ({ file, fresh }: { file: FileAsset; fresh?: boolean }) => {
      const plan = await api.files.articlePlan(file.id)
      if (plan.pageCount === null && plan.parts === 1) run.mutate({ file, fresh, pages: '', parts: 1 })
      else setSetup({ file, fresh, plan })
    },
  })
  const start = (file: FileAsset, fresh?: boolean) => {
    run.reset()
    prepare.mutate({ file, fresh })
  }

  const editor = open ? (
    <Suspense fallback={<SkeletonList rows={4} />}>
      <ArticleDraftEditor
        // A new draft replaces the editor's content.
        key={open.version}
        file={open.file}
        draft={open.draft}
        onCancel={() => setOpen(undefined)}
        onRenew={() => start(open.file, true)}
        renewing={prepare.isPending || run.isPending || !!setup}
        renewError={run.error ?? prepare.error}
      />
    </Suspense>
  ) : null
  const dialog = setup ? (
    <ArticleSetupDialog
      key={setup.file.id}
      file={setup.file}
      initial={setup.plan}
      onCancel={() => setSetup(undefined)}
      onDraft={(pages, plan) => {
        setSetup(undefined)
        run.mutate({ file: setup.file, fresh: setup.fresh, pages, parts: plan.parts })
      }}
    />
  ) : null
  const busyFile = run.isPending
    ? run.variables?.file
    : prepare.isPending
      ? prepare.variables?.file
      : undefined
  const failed = run.isError
    ? run.variables?.file.id
    : prepare.isError
      ? prepare.variables?.file.id
      : undefined
  return {
    /** The draft being reviewed, to show instead of the screen; null when none is open. */
    editor,
    /** Asking which pages, or to accept the parts: shown over the screen when open. */
    dialog,
    start: (file: FileAsset) => start(file),
    /** The upload being drafted now, if any. */
    drafting: busyFile?.id,
    /** What the drafting upload shows: "Generating draft…", or which part of a long one. */
    status: progress
      ? t('files.generatingPart', { part: progress.done + 1, count: progress.total })
      : t('files.generatingArticle'),
    busy: run.isPending || prepare.isPending || !!setup,
    error: run.error ?? prepare.error,
    /** The upload whose draft failed last. */
    failed,
  }
}
