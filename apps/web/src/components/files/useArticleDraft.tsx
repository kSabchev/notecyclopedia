import type { FileAsset } from '@nc/shared'
import { useMutation } from '@tanstack/react-query'
import { Suspense, lazy, useState } from 'react'
import { type ArticleDraft, type Kept, api } from '../../lib/api'
import { SkeletonList } from '../feedback'

// The editor (about 410 kB) loads only when an article draft is opened.
const ArticleDraftEditor = lazy(() => import('./ArticleDraftEditor'))

/**
 * Turning an upload into a wiki article: `start(file)` drafts it with AI, and `editor` is then the draft to review
 * and save, shown in place of the screen. Shared by Uploads and the lecture cards.
 */
export function useArticleDraft() {
  const [open, setOpen] = useState<{ file: FileAsset; draft: Kept<ArticleDraft>; version: number }>()
  const create = useMutation({
    mutationFn: ({ file, fresh }: { file: FileAsset; fresh?: boolean }) =>
      api.files.articleDraft(file.id, fresh),
    onSuccess: (draft, { file }) => setOpen((d) => ({ file, draft, version: (d?.version ?? 0) + 1 })),
  })
  const editor = open ? (
    <Suspense fallback={<SkeletonList rows={4} />}>
      <ArticleDraftEditor
        // A new draft replaces the editor's content.
        key={open.version}
        file={open.file}
        draft={open.draft}
        onCancel={() => setOpen(undefined)}
        onRenew={() => create.mutate({ file: open.file, fresh: true })}
        renewing={create.isPending}
        renewError={create.error}
      />
    </Suspense>
  ) : null
  return {
    /** The draft being reviewed, to show instead of the screen; null when none is open. */
    editor,
    start: (file: FileAsset) => create.mutate({ file }),
    /** The upload being drafted now, if any. */
    drafting: create.isPending ? create.variables?.file.id : undefined,
    busy: create.isPending,
    error: create.error,
    /** The upload whose draft failed last. */
    failed: create.isError ? create.variables?.file.id : undefined,
  }
}
