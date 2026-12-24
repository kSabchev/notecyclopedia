import type { FileAsset } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { EditorContent, useEditor } from '@tiptap/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import type { ArticleDraft, Kept } from '../../lib/api'
import { keys } from '../../lib/queryKeys'
import { EditorToolbar } from '../EditorToolbar'
import { forEditor, fromEditor } from '../editor-doc'
import { editorExtensions } from '../extensions'
import { KeptResult, Spinner } from '../feedback'
import { ErrorNote, Field, btn, inputCls } from '../ui'

/** An article drafted from an upload, to review and edit before it becomes a page. Loaded on demand from Files. */
export default function ArticleDraftEditor({
  file,
  draft,
  onCancel,
  onRenew,
  renewing,
  renewError,
}: {
  file: FileAsset
  draft: Kept<ArticleDraft>
  onCancel: () => void
  /** Draft again, spending credits, instead of the kept draft. */
  onRenew: () => void
  renewing: boolean
  renewError: Error | null
}) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [title, setTitle] = useState(draft.title)
  const [tags, setTags] = useState(draft.tags.join(', '))
  const [lectureNumber, setLectureNumber] = useState(file.lectureNumber ? String(file.lectureNumber) : '')
  const parsedLectureNumber = lectureNumber.trim() ? Number(lectureNumber) : null
  const lectureNumberValid =
    parsedLectureNumber === null ||
    (Number.isSafeInteger(parsedLectureNumber) &&
      parsedLectureNumber > 0 &&
      parsedLectureNumber <= 2_147_483_647)
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const courseName = courses.data?.find((course) => course.id === file.courseId)?.name
  const editor = useEditor({
    extensions: editorExtensions,
    content: forEditor(draft.content),
    immediatelyRender: true,
    editorProps: { attributes: { 'aria-label': t('editor.content'), class: 'min-h-[50vh]' } },
  })
  const save = useMutation({
    mutationFn: () =>
      api.pages.create({
        courseId: file.courseId,
        sourceFileId: file.id,
        title: title.trim(),
        type: 'lecture',
        lectureNumber: parsedLectureNumber,
        tags: tags
          .split(',')
          .map((tag) => tag.trim())
          .filter(Boolean),
        aiVisible: true,
        content: editor ? fromEditor(editor) : draft.content,
      }),
    onSuccess: async (page) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: keys.pages.any }),
        qc.invalidateQueries({ queryKey: keys.formulas.any }),
        // Uploads and lecture cards show the articles made from each file.
        qc.invalidateQueries({ queryKey: keys.files.any }),
      ])
      await navigate({ to: '/pages/$pageId', params: { pageId: page.id } })
    },
  })

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3.5 md:px-8">
        <button type="button" className={btn('ghost')} onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <span className="font-semibold">{t('files.reviewArticle')}</span>
        <span className="ml-auto text-sm text-muted">{courseName}</span>
        <button
          type="button"
          className={btn('primary')}
          disabled={save.isPending || !editor || !title.trim() || !lectureNumberValid}
          onClick={() => save.mutate()}
        >
          {save.isPending && <Spinner />}
          {t('files.acceptArticle')}
        </button>
      </header>
      <div className="mx-auto flex w-full max-w-[900px] flex-col gap-4 px-6 py-8">
        <p className="m-0 text-sm text-muted">{t('files.reviewArticleHint', { name: file.name })}</p>
        <KeptResult at={draft.rememberedAt} renewing={renewing} onRenew={onRenew} />
        <ErrorNote error={renewError} />
        <input
          aria-label={t('editor.title')}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          className="border-0 bg-transparent p-0 font-serif text-[40px] font-semibold text-ink outline-offset-4"
        />
        <input
          aria-label={t('editor.tags')}
          value={tags}
          onChange={(event) => setTags(event.target.value)}
          placeholder={t('editor.tags')}
          className={inputCls}
        />
        <Field label={t('editor.lectureNumber')} htmlFor="article-lecture-number">
          <input
            id="article-lecture-number"
            className={inputCls}
            type="number"
            min={1}
            max={2_147_483_647}
            step={1}
            value={lectureNumber}
            aria-invalid={!lectureNumberValid}
            onChange={(event) => setLectureNumber(event.target.value)}
          />
          <p className="m-0 text-xs text-muted">{t('editor.lectureNumberHint')}</p>
        </Field>
        <section className="overflow-clip rounded-[14px] border border-line bg-surface">
          {editor && <EditorToolbar editor={editor} courseId={file.courseId} />}
          <div className="px-6 py-8 md:px-12">
            <EditorContent editor={editor} className="prose-nc" />
          </div>
        </section>
        <ErrorNote error={save.error} />
      </div>
    </div>
  )
}
