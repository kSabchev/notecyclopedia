import type { QuizQuestion } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useConfirm } from './FeedbackProvider'
import { ErrorNote, btn, inputCls } from './ui'

/** Questions of the course: editors share theirs or write new ones, and every member practises them. */

function useRefresh() {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: ['quiz-questions'] })
    qc.invalidateQueries({ queryKey: ['quiz-stats'] })
  }
}

const linkButton = 'cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold'

/**
 * An editor's controls on a saved question: share one of their own with the course, or correct or remove a course
 * question (members keep their copies of a removed one).
 */
export function CourseQuestionControls({ question: q }: { question: QuizQuestion }) {
  const { t } = useTranslation()
  const refresh = useRefresh()
  const confirm = useConfirm()
  const id = useId()
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState({ question: q.question, answer: q.answer })
  const share = useMutation({ mutationFn: () => api.lectures.shareQuestion(q.id), onSuccess: refresh })
  const save = useMutation({
    mutationFn: () => api.lectures.editCourseQuestion(q.courseQuestionId as string, text),
    onSuccess: () => {
      setEditing(false)
      refresh()
    },
  })
  const remove = useMutation({
    mutationFn: () => api.lectures.removeCourseQuestion(q.courseQuestionId as string),
    onSuccess: refresh,
  })
  if (!q.courseQuestionId)
    return (
      <>
        <button
          type="button"
          className={`${linkButton} text-accent`}
          disabled={share.isPending}
          onClick={() => share.mutate()}
        >
          {t('courseQuestions.share')}
        </button>
        {share.isError && <ErrorNote error={share.error} />}
      </>
    )
  return (
    <>
      <button
        type="button"
        className={`${linkButton} text-accent`}
        aria-expanded={editing}
        onClick={() => {
          setText({ question: q.question, answer: q.answer })
          setEditing((e) => !e)
        }}
      >
        {t('courseQuestions.edit')}
      </button>
      <button
        type="button"
        className={`${linkButton} text-danger`}
        disabled={remove.isPending}
        onClick={async () => {
          if (
            await confirm({
              title: t('courseQuestions.confirmRemove'),
              body: t('courseQuestions.confirmRemoveBody'),
              confirmLabel: t('courseQuestions.remove'),
              danger: true,
            })
          )
            remove.mutate()
        }}
      >
        {t('courseQuestions.remove')}
      </button>
      {editing && (
        <form
          className="flex basis-full flex-col gap-2"
          aria-label={t('courseQuestions.edit')}
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate()
          }}
        >
          <label htmlFor={`${id}-q`} className="text-[13px] font-semibold text-muted">
            {t('courseQuestions.question')}
          </label>
          <textarea
            id={`${id}-q`}
            rows={2}
            maxLength={1000}
            className={inputCls}
            value={text.question}
            onChange={(e) => setText((x) => ({ ...x, question: e.target.value }))}
          />
          <label htmlFor={`${id}-a`} className="text-[13px] font-semibold text-muted">
            {t('courseQuestions.answer')}
          </label>
          <textarea
            id={`${id}-a`}
            rows={3}
            maxLength={3000}
            className={inputCls}
            value={text.answer}
            onChange={(e) => setText((x) => ({ ...x, answer: e.target.value }))}
          />
          <p className="m-0 text-xs text-muted">{t('courseQuestions.editHint')}</p>
          <div className="flex gap-2">
            <button
              type="submit"
              className={btn('primary', 'sm')}
              disabled={save.isPending || !text.question.trim() || !text.answer.trim()}
            >
              {t('courseQuestions.save')}
            </button>
            <button type="button" className={btn('secondary', 'sm')} onClick={() => setEditing(false)}>
              {t('courseQuestions.cancel')}
            </button>
          </div>
          <ErrorNote error={save.error} />
        </form>
      )}
      {remove.isError && <ErrorNote error={remove.error} />}
    </>
  )
}

/** An editor writes a question about one of the course's pages for every member to practise. */
export function WriteCourseQuestion({ courseId, lecture }: { courseId: string; lecture?: number }) {
  const { t } = useTranslation()
  const refresh = useRefresh()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState({ pageId: '', question: '', answer: '' })
  const pages = useQuery({
    queryKey: ['pages', 'course', courseId],
    queryFn: () => api.pages.list(courseId),
    enabled: open,
  })
  const choices = (pages.data ?? []).filter((p) => lecture === undefined || p.lectureNumber === lecture)
  const write = useMutation({
    mutationFn: () => api.lectures.writeCourseQuestion(form),
    onSuccess: () => {
      setForm((f) => ({ ...f, question: '', answer: '' }))
      refresh()
    },
  })
  if (!open)
    return (
      <button type="button" className={`${btn('secondary', 'sm')} self-start`} onClick={() => setOpen(true)}>
        {t('courseQuestions.write')}
      </button>
    )
  return (
    <form
      aria-label={t('courseQuestions.write')}
      className="flex flex-col gap-2 rounded-[12px] border border-line bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault()
        write.mutate()
      }}
    >
      <p className="m-0 text-sm text-muted">{t('courseQuestions.writeHint')}</p>
      <label htmlFor={`${id}-page`} className="text-[13px] font-semibold text-muted">
        {t('courseQuestions.page')}
      </label>
      <select
        id={`${id}-page`}
        className={inputCls}
        value={form.pageId}
        onChange={(e) => setForm((f) => ({ ...f, pageId: e.target.value }))}
      >
        <option value="">{t('courseQuestions.choosePage')}</option>
        {choices.map((p) => (
          <option key={p.id} value={p.id}>
            {p.lectureNumber === null
              ? p.title
              : `${t('page.lectureNumber', { n: p.lectureNumber })} · ${p.title}`}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-q`} className="text-[13px] font-semibold text-muted">
        {t('courseQuestions.question')}
      </label>
      <textarea
        id={`${id}-q`}
        rows={2}
        maxLength={1000}
        className={inputCls}
        value={form.question}
        onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
      />
      <label htmlFor={`${id}-a`} className="text-[13px] font-semibold text-muted">
        {t('courseQuestions.answer')}
      </label>
      <textarea
        id={`${id}-a`}
        rows={3}
        maxLength={3000}
        className={inputCls}
        value={form.answer}
        onChange={(e) => setForm((f) => ({ ...f, answer: e.target.value }))}
      />
      <div className="flex gap-2">
        <button
          type="submit"
          className={btn('primary', 'sm')}
          disabled={write.isPending || !form.pageId || !form.question.trim() || !form.answer.trim()}
        >
          {t('courseQuestions.add')}
        </button>
        <button type="button" className={btn('secondary', 'sm')} onClick={() => setOpen(false)}>
          {t('courseQuestions.close')}
        </button>
      </div>
      {write.isSuccess && (
        <p role="status" className="m-0 text-sm text-ink-2">
          {t('courseQuestions.added')}
        </p>
      )}
      <ErrorNote error={write.error} />
    </form>
  )
}
