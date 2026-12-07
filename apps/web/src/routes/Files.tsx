import { type FileAsset, canDraftArticle } from '@nc/shared'
import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { Fragment, Suspense, lazy, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useConfirm, useToast } from '../components/FeedbackProvider'
import { FileDrop } from '../components/FileDrop'
import { FilePreview, isTextPreviewable } from '../components/FilePreview'
import { TrashIcon } from '../components/Icons'
import { Skeleton, SkeletonList, Spinner, usePageTitle } from '../components/feedback'
import { LectureMark } from '../components/files/LectureMark'
import { Empty, ErrorNote, FileBadge, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import type { ArticleDraft, Kept } from '../lib/api'
import { bytes, timeAgo } from '../lib/format'
import { useTaken } from '../lib/lectures'

// The editor (about 410 kB) loads only when an article draft is opened, not with the list of uploads.
const ArticleDraftEditor = lazy(() => import('../components/files/ArticleDraftEditor'))

/** Uploads load a page at a time. */
const PAGE_SIZE = 50

export function Files() {
  const { t } = useTranslation()
  const toast = useToast()
  const confirm = useConfirm()
  usePageTitle(t('nav.files'))
  const qc = useQueryClient()
  const [articleDraft, setArticleDraft] = useState<{
    file: FileAsset
    draft: Kept<ArticleDraft>
    version: number
  }>()
  const courses = useQuery({ queryKey: ['courses'], queryFn: api.courses.list })
  const editable = courses.data?.filter((c) => c.role !== 'viewer') ?? []
  const [courseId, setCourseId] = useState<string>()
  const [preview, setPreview] = useState<string | null>(null)
  const [original, setOriginal] = useState('')
  const originalNumber = Number(original)
  const target = courseId ?? editable[0]?.id
  const upTaken = useTaken(
    editable.find((c) => c.id === target),
    original.trim() ? originalNumber : null,
  )
  const originalValid =
    !original.trim() || (Number.isSafeInteger(originalNumber) && originalNumber > 0 && !upTaken.taken)
  // Search by name and filter by course, a page of uploads at a time.
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [shownCourse, setShownCourse] = useState('')
  useEffect(() => {
    const id = setTimeout(() => setQuery(search.trim()), 250)
    return () => clearTimeout(id)
  }, [search])
  const files = useInfiniteQuery({
    queryKey: ['files', 'list', query, shownCourse],
    queryFn: ({ pageParam }) =>
      api.files.list({
        q: query || undefined,
        courseId: shownCourse || undefined,
        offset: String(pageParam),
        limit: String(PAGE_SIZE),
      }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length === PAGE_SIZE ? all.length * PAGE_SIZE : undefined),
    // Keep the current list while a search or filter loads, instead of blanking it.
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.data?.pages.flat().some((f) => f.status === 'uploaded' || f.status === 'processing')
        ? 2000
        : false,
  })
  const list = files.data?.pages.flat()
  const remove = useMutation({
    mutationFn: api.files.remove,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['files'] })
      toast(t('toast.deleted'))
    },
  })
  const createArticle = useMutation({
    mutationFn: ({ file, fresh }: { file: FileAsset; fresh?: boolean }) =>
      api.files.articleDraft(file.id, fresh),
    onSuccess: (draft, { file }) => setArticleDraft((d) => ({ file, draft, version: (d?.version ?? 0) + 1 })),
  })
  const courseName = (id: string) => courses.data?.find((c) => c.id === id)?.name

  if (articleDraft)
    return (
      <Suspense fallback={<SkeletonList rows={4} />}>
        <ArticleDraftEditor
          // A new draft replaces the editor's content.
          key={articleDraft.version}
          file={articleDraft.file}
          draft={articleDraft.draft}
          onCancel={() => setArticleDraft(undefined)}
          onRenew={() => createArticle.mutate({ file: articleDraft.file, fresh: true })}
          renewing={createArticle.isPending}
          renewError={createArticle.error}
        />
      </Suspense>
    )

  return (
    <div className="flex flex-col gap-6 px-6 pb-18 pt-10 md:px-12">
      <h1 className="m-0 text-[40px] font-extrabold tracking-[-0.025em]">{t('files.title')}</h1>
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="up-course" className="text-[13px] font-semibold text-muted">
            {t('files.course')}
          </label>
          <select
            id="up-course"
            className={inputCls}
            value={target ?? ''}
            onChange={(e) => setCourseId(e.target.value)}
          >
            {editable.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="up-original" className="text-[13px] font-semibold text-muted">
            {t('files.originalOf')}
          </label>
          <input
            id="up-original"
            type="number"
            min={1}
            inputMode="numeric"
            className={`${inputCls} w-40`}
            value={original}
            aria-invalid={!originalValid}
            aria-describedby="up-original-hint up-original-taken"
            onChange={(e) => setOriginal(e.target.value)}
          />
        </div>
      </div>
      <div className="flex max-w-[720px] flex-col gap-1 text-xs">
        <p id="up-original-hint" className="m-0 text-muted">
          {t('files.originalHint')}
        </p>
        <p
          id="up-original-taken"
          className={`m-0 ${upTaken.taken ? 'font-semibold text-danger' : 'text-muted'}`}
        >
          {upTaken.note}
        </p>
      </div>
      {/* Until your courses load there is nowhere to upload to: a file dropped then would be refused. */}
      {courses.isPending ? (
        <Skeleton className="h-28 w-full rounded-[14px]" />
      ) : (
        <FileDrop
          courseId={originalValid ? target : undefined}
          lectureNumber={original.trim() && originalValid ? originalNumber : undefined}
          onUploaded={() => setOriginal('')}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-1.5">
          <label htmlFor="files-search" className="text-[13px] font-semibold text-muted">
            {t('files.search')}
          </label>
          <input
            id="files-search"
            type="search"
            className={inputCls}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="files-course" className="text-[13px] font-semibold text-muted">
            {t('files.filterCourse')}
          </label>
          <select
            id="files-course"
            className={inputCls}
            value={shownCourse}
            onChange={(e) => setShownCourse(e.target.value)}
          >
            <option value="">{t('files.allCourses')}</option>
            {courses.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {files.isPending && <SkeletonList rows={4} />}
      <ErrorNote error={files.error} />
      {list?.length === 0 && <Empty>{query || shownCourse ? t('files.noMatch') : t('files.none')}</Empty>}
      {!!list?.length && (
        <div
          aria-busy={files.isPlaceholderData || undefined}
          className={`overflow-x-auto rounded-[12px] border border-line bg-surface transition-opacity ${files.isPlaceholderData ? 'opacity-60' : ''}`}
        >
          <table className="w-full min-w-[640px] border-collapse text-sm">
            <tbody>
              {list.map((f) => (
                <Fragment key={f.id}>
                  <tr className="border-t border-line-soft first:border-0">
                    <td className="w-16 py-3 pl-5">
                      <FileBadge name={f.name} />
                    </td>
                    <td className="py-3 font-medium">
                      <a
                        href={api.files.url(f.id, true)}
                        target="_blank"
                        rel="noreferrer"
                        className="text-ink"
                      >
                        {f.name}
                      </a>
                      {f.error && <div className="text-xs text-danger">{f.error}</div>}
                      <LectureMark file={f} courses={editable} />
                      {!!f.articles?.length && (
                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                          {f.articles.map((a) => (
                            <Link
                              key={a.id}
                              to="/pages/$pageId"
                              params={{ pageId: a.id }}
                              className="rounded-md bg-ok-soft px-2 py-0.5 font-semibold text-ok no-underline"
                            >
                              {t('files.articleBadge', { title: a.title })}
                            </Link>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 text-muted">{courseName(f.courseId)}</td>
                    <td className="py-3 font-mono text-xs text-muted">{bytes(f.size)}</td>
                    <td
                      className={`py-3 text-xs font-semibold ${f.status === 'indexed' ? 'text-ok' : f.status === 'failed' ? 'text-danger' : 'text-muted'}`}
                    >
                      {t(`files.status.${f.status}`)}
                    </td>
                    <td className="py-3 text-muted">{timeAgo(f.createdAt)}</td>
                    <td className="py-3 pr-3 text-right">
                      {f.status === 'indexed' &&
                        canDraftArticle(f.name) &&
                        editable.some((course) => course.id === f.courseId) && (
                          <button
                            type="button"
                            disabled={createArticle.isPending}
                            onClick={async () => {
                              // A draft costs credits: make another only on purpose.
                              if (
                                f.articles?.length &&
                                !(await confirm({
                                  title: t('files.confirmAnotherArticle'),
                                  body: t('files.confirmAnotherArticleBody', {
                                    title: f.articles.map((a) => a.title).join(', '),
                                  }),
                                  confirmLabel: t('files.createAnotherArticle'),
                                }))
                              )
                                return
                              createArticle.mutate({ file: f })
                            }}
                            className={`${btn(f.articles?.length ? 'ghost' : 'secondary', 'sm')} mr-2`}
                          >
                            {/* Only the file being turned into an article shows it is working; the others are just unavailable. */}
                            {createArticle.isPending && createArticle.variables?.file.id === f.id ? (
                              <span role="status" className="inline-flex items-center gap-2">
                                <Spinner />
                                {t('files.generatingArticle')}
                              </span>
                            ) : f.articles?.length ? (
                              t('files.createAnotherArticle')
                            ) : (
                              t('files.createArticle')
                            )}
                          </button>
                        )}
                      {isTextPreviewable(f.name) && (
                        <button
                          type="button"
                          aria-expanded={preview === f.id}
                          onClick={() => setPreview(preview === f.id ? null : f.id)}
                          className={`${btn('ghost', 'sm')} mr-1`}
                        >
                          {preview === f.id ? t('files.hidePreview') : t('files.preview')}
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`${t('files.remove')} ${f.name}`}
                        onClick={async () => {
                          const ok = await confirm({
                            title: t('files.confirmRemove', { name: f.name }),
                            body: t('files.confirmRemoveBody'),
                            confirmLabel: t('files.remove'),
                            danger: true,
                          })
                          if (ok) remove.mutate(f.id)
                        }}
                        className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg text-muted hover:bg-line-soft"
                      >
                        <TrashIcon size={16} />
                      </button>
                    </td>
                  </tr>
                  {preview === f.id && (
                    <tr>
                      <td colSpan={7} className="px-5 pb-5">
                        <FilePreview file={f} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {files.hasNextPage && (
        <div>
          <button
            type="button"
            className={btn('secondary')}
            disabled={files.isFetchingNextPage}
            onClick={() => files.fetchNextPage()}
          >
            {t('files.more')}
          </button>
        </div>
      )}
      <ErrorNote error={files.error ?? createArticle.error} />
    </div>
  )
}
