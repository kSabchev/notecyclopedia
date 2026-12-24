import { type DocJSON, markdownBlocks } from '@nc/doc'
import { PAGE_TYPES, type Page, type PageType } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { EditorContent, type JSONContent, useEditor } from '@tiptap/react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { EditorToolbar } from '../components/EditorToolbar'
import { useConfirm } from '../components/FeedbackProvider'
import { FileDrop } from '../components/FileDrop'
import { BackIcon } from '../components/Icons'
import { CourseSetup } from '../components/NewCourse'
import { forEditor, fromEditor } from '../components/editor-doc'
import { editorExtensions } from '../components/extensions'
import { KeptResult, SkeletonPage, Spinner, usePageTitle } from '../components/feedback'
import { ErrorNote, Field, btn, inputCls } from '../components/ui'
import { ApiError, api } from '../lib/api'
import { formatCost } from '../lib/format'
import { takeAppend } from '../lib/page-draft'
import { keys } from '../lib/queryKeys'

function EditorScreen({ page, defaultCourseId }: { page: Page | null; defaultCourseId?: string }) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const editable = courses.data?.filter((c) => c.role !== 'viewer') ?? []
  const [title, setTitle] = useState(page?.title ?? '')
  const [selectedCourse, setCourseId] = useState(defaultCourseId)
  const courseId =
    page?.courseId ?? editable.find((c) => c.id === selectedCourse)?.id ?? editable[0]?.id ?? ''
  const [type, setType] = useState<PageType>(page?.type ?? 'lecture')
  const [lectureNumber, setLectureNumber] = useState(page?.lectureNumber?.toString() ?? '')
  const parsedLectureNumber = lectureNumber.trim() ? Number(lectureNumber) : null
  const lectureNumberValid =
    parsedLectureNumber === null ||
    (Number.isSafeInteger(parsedLectureNumber) &&
      parsedLectureNumber > 0 &&
      parsedLectureNumber <= 2_147_483_647)
  const [tags, setTags] = useState(page?.tags.join(', ') ?? '')
  const [aiVisible, setAiVisible] = useState(page?.aiVisible ?? true)
  const [mistake, setMistake] = useState(page?.content.mistakeNote?.mistake ?? '')
  const [hint, setHint] = useState(page?.content.mistakeNote?.hint ?? '')
  const incompleteNote = Boolean(mistake.trim()) !== Boolean(hint.trim())
  const [message, setMessage] = useState('')
  const [dirty, setDirty] = useState(false)

  const editor = useEditor({
    extensions: editorExtensions,
    content: forEditor(page?.content ?? { type: 'doc', content: [{ type: 'paragraph' }] }),
    immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': 'Page content', class: 'min-h-[50vh]' } },
    onUpdate: () => setDirty(true),
  })
  // An addition handed over from elsewhere (an AI answer): inserted at the end as an unsaved change to review.
  const [appended, setAppended] = useState<string | null>(null)
  useEffect(() => {
    if (!editor || !page) return
    const draft = takeAppend(page.id)
    if (!draft) return
    editor.commands.insertContentAt(editor.state.doc.content.size, [
      { type: 'heading', attrs: { level: 3 }, content: [{ type: 'text', text: draft.title }] },
      ...(markdownBlocks(draft.markdown) as JSONContent[]),
    ])
    setDirty(true)
    setAppended(draft.title)
  }, [editor, page])

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const save = useMutation({
    mutationFn: async () => {
      const body = {
        title: title.trim() || t('common.untitled'),
        type,
        lectureNumber: parsedLectureNumber,
        tags: tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        aiVisible,
        content: {
          ...(editor ? fromEditor(editor) : { type: 'doc' }),
          mistakeNote: mistake.trim() ? { mistake: mistake.trim(), hint: hint.trim() } : undefined,
        } as DocJSON,
      }
      return page
        ? api.pages.update(page.id, { ...body, baseRevision: page.revision, message: message || undefined })
        : api.pages.create({ ...body, courseId })
    },
    onSuccess: (saved) => {
      setDirty(false)
      qc.invalidateQueries({ queryKey: keys.pages.any })
      qc.invalidateQueries({ queryKey: keys.formulas.any })
      qc.setQueryData(keys.page(saved.id), saved)
      navigate({ to: '/pages/$pageId', params: { pageId: saved.id } })
    },
  })
  const conflict = save.error instanceof ApiError && save.error.status === 409

  // A theory page can be drafted as a topic hub from the course's notes; the draft only fills the editor.
  const draftHub = useMutation({
    mutationFn: (fresh?: boolean) => api.ai.topicHub(courseId, title.trim(), fresh),
    onSuccess: async (draft) => {
      if (!editor) return
      if (!editor.isEmpty && !(await confirm({ title: t('editor.hub.replace') }))) return
      editor.commands.setContent(forEditor(draft.content))
      setDirty(true)
    },
  })

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-line bg-surface px-6 py-3.5 md:px-8">
        <Link
          to={page ? '/pages/$pageId' : '/wiki'}
          params={page ? { pageId: page.id } : undefined}
          aria-label={t('editor.preview')}
          className="flex h-11 w-11 items-center justify-center rounded-[10px] text-ink hover:bg-line-soft"
        >
          <BackIcon size={20} />
        </Link>
        <span className="font-semibold">{page ? page.title : t('nav.newPage')}</span>
        <span className="inline-flex items-center gap-1.5 text-[13px] text-muted">
          <span className={`h-2 w-2 rounded-full ${dirty ? 'bg-ai-on-dark' : page ? 'bg-ok' : 'bg-muted'}`} />
          {save.isPending
            ? t('editor.saving')
            : dirty
              ? t('editor.unsaved')
              : page
                ? t('editor.saved')
                : t('editor.draft')}
        </span>
        <div className="ml-auto flex flex-wrap gap-2.5">
          <button
            type="button"
            className={btn('primary')}
            disabled={save.isPending || !courseId || !lectureNumberValid || incompleteNote}
            onClick={() => save.mutate()}
          >
            {save.isPending && <Spinner />}
            {t('editor.publish')}
          </button>
        </div>
      </header>

      {!page && !courseId && (
        <div className="px-6 pt-6 md:px-8">
          {courses.isPending ? (
            <Spinner />
          ) : courses.isError ? (
            <ErrorNote error={courses.error} />
          ) : (
            <CourseSetup viewerOnly={courses.data.length > 0} />
          )}
        </div>
      )}
      <div className="flex flex-1 flex-wrap items-start gap-8 p-6 md:p-8">
        <section
          aria-label="Page editor"
          className="min-w-0 flex-[999_1_560px] overflow-clip rounded-[14px] border border-line bg-surface"
        >
          {editor && <EditorToolbar editor={editor} courseId={courseId || undefined} pageId={page?.id} />}
          <div className="mx-auto box-border flex w-full max-w-[820px] flex-col gap-5 px-6 pb-14 pt-10 md:px-14">
            <label htmlFor="page-title" className="sr-only">
              {t('editor.title')}
            </label>
            <input
              id="page-title"
              value={title}
              placeholder={t('editor.title')}
              onChange={(e) => {
                setTitle(e.target.value)
                setDirty(true)
              }}
              className="border-0 bg-transparent p-0 font-serif text-[40px] font-semibold text-ink outline-offset-4"
            />
            {type === 'theory' && (
              <div className="flex flex-col gap-2 rounded-[12px] border border-line bg-ai-soft px-4 py-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    className={btn('ai', 'sm')}
                    disabled={!courseId || title.trim().length < 2 || draftHub.isPending}
                    onClick={() => draftHub.mutate(undefined)}
                  >
                    {draftHub.isPending && <Spinner />}
                    {draftHub.isPending ? t('editor.hub.drafting') : t('editor.hub.draft')}
                  </button>
                  <span className="min-w-0 flex-1 text-sm text-muted">{t('editor.hub.hint')}</span>
                </div>
                {draftHub.data && (
                  <p className="m-0 text-sm">
                    {t('editor.hub.drafted', { count: draftHub.data.targets })}
                    {/* A kept draft cost nothing this time. */}
                    {!draftHub.data.rememberedAt &&
                      draftHub.data.usage?.costUsd != null &&
                      ` · ≈ ${formatCost(draftHub.data.usage.costUsd)}`}
                  </p>
                )}
                <KeptResult
                  at={draftHub.data?.rememberedAt}
                  renewing={draftHub.isPending}
                  onRenew={() => draftHub.mutate(true)}
                />
                <ErrorNote error={draftHub.error} />
              </div>
            )}
            <EditorContent editor={editor} className="prose-nc" />
          </div>
        </section>

        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-6">
          {appended && (
            <p role="status" className="m-0 rounded-[10px] bg-ai-soft px-4 py-3 text-sm">
              {t('editor.appended', { title: appended })}
            </p>
          )}
          {conflict && <ErrorNote error={t('editor.conflict')} />}
          {!conflict && <ErrorNote error={save.error} />}
          <section
            aria-labelledby="h-props"
            className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-surface p-5"
          >
            <h2 id="h-props" className="m-0 text-[17px] font-bold">
              {t('editor.settings')}
            </h2>
            {courseId && (
              <Field label={t('editor.course')} htmlFor="course">
                <select
                  id="course"
                  className={inputCls}
                  value={courseId}
                  disabled={!!page}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  {editable.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field label={t('editor.type')} htmlFor="ptype">
              <select
                id="ptype"
                className={inputCls}
                value={type}
                onChange={(e) => {
                  setType(e.target.value as PageType)
                  setDirty(true)
                }}
              >
                {PAGE_TYPES.map((x) => (
                  <option key={x} value={x}>
                    {t(`editor.types.${x}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label={t(type === 'seminar' ? 'editor.practisesLecture' : 'editor.lectureNumber')}
              htmlFor="lecture-number"
            >
              <input
                id="lecture-number"
                className={inputCls}
                type="number"
                min={1}
                max={2_147_483_647}
                step={1}
                value={lectureNumber}
                aria-invalid={!lectureNumberValid}
                onChange={(e) => {
                  setLectureNumber(e.target.value)
                  setDirty(true)
                }}
              />
              <p className="m-0 text-xs text-muted">
                {t(type === 'seminar' ? 'editor.practisesLectureHint' : 'editor.lectureNumberHint')}
              </p>
            </Field>
            <Field label={t('editor.tags')} htmlFor="tags">
              <input
                id="tags"
                className={inputCls}
                value={tags}
                onChange={(e) => {
                  setTags(e.target.value)
                  setDirty(true)
                }}
              />
            </Field>
            {page && (
              <Field label={t('editor.message')} htmlFor="msg">
                <input
                  id="msg"
                  className={inputCls}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </Field>
            )}
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium">
              <input
                type="checkbox"
                className="h-[18px] w-[18px] accent-ai"
                checked={aiVisible}
                onChange={(e) => {
                  setAiVisible(e.target.checked)
                  setDirty(true)
                }}
              />
              {t('editor.aiVisible')}
            </label>
            <details>
              <summary className="cursor-pointer py-3 text-sm font-semibold">
                {t('editor.mistakeNote')}
              </summary>
              <p className="mt-0 text-sm text-muted">{t('editor.noteHelp')}</p>
              <label className="flex flex-col gap-1 text-sm">
                {t('editor.mistake')}
                <textarea
                  className="rounded-lg border border-line-strong bg-surface p-2"
                  maxLength={160}
                  value={mistake}
                  onChange={(e) => {
                    setMistake(e.target.value)
                    setDirty(true)
                  }}
                />
              </label>
              <label className="mt-3 flex flex-col gap-1 text-sm">
                {t('editor.retryHint')}
                <textarea
                  className="rounded-lg border border-line-strong bg-surface p-2"
                  maxLength={300}
                  value={hint}
                  onChange={(e) => {
                    setHint(e.target.value)
                    setDirty(true)
                  }}
                />
              </label>
            </details>
            {incompleteNote && (
              <p role="status" className="m-0 text-sm text-danger">
                {t('editor.incompleteNote')}
              </p>
            )}
          </section>
          {page && (
            <section
              aria-labelledby="h-files"
              className="flex flex-col gap-3.5 rounded-[14px] border border-line bg-surface p-5"
            >
              <h2 id="h-files" className="m-0 text-[17px] font-bold">
                {t('page.files')}
              </h2>
              <FileDrop courseId={page.courseId} pageId={page.id} compact />
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}

export function PageEdit() {
  const { pageId } = useParams({ from: '/app/pages/$pageId/edit' })
  const page = useQuery({ queryKey: keys.page(pageId), queryFn: () => api.pages.get(pageId) })
  usePageTitle(page.data?.title)
  if (page.isPending) return <SkeletonPage />
  if (page.error)
    return (
      <div className="p-10">
        <ErrorNote error={page.error} />
      </div>
    )
  return <EditorScreen key={`${page.data.id}-${page.data.revision}`} page={page.data} />
}

export function PageNew() {
  const { t } = useTranslation()
  const { courseId } = useSearch({ from: '/app/pages/new' })
  usePageTitle(t('nav.newPage'))
  return <EditorScreen page={null} defaultCourseId={courseId} />
}
