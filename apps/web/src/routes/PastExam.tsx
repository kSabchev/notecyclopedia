import type { Course } from '@nc/shared'
import {
  type PastExam as Exam,
  MAX_EXAM_PROBLEMS,
  MAX_PROBLEM_TEXT,
  type PastExamInput,
  type PastExamProblem,
} from '@nc/study'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useParams, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useConfirm } from '../components/FeedbackProvider'
import { LectureLabel } from '../components/LectureLinks'
import { Markdown } from '../components/Markdown'
import { lectureNames, useExamDate } from '../components/PastExams'
import { SkeletonPage, Spinner, usePageTitle } from '../components/feedback'
import { Empty, ErrorNote, SectionHeader, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { keys, studyKeys } from '../lib/queryKeys'

/** A past exam: its problems with the lecture each drew on, an example problem and your own calculator for it. */
export function PastExam() {
  const { t } = useTranslation()
  const { examId } = useParams({ from: '/app/study/exams/$examId' })
  const search = useSearch({ from: '/app/study/exams/$examId' })
  const isNew = examId === 'new'
  const exam = useQuery({
    queryKey: studyKeys.pastExam(examId),
    queryFn: () => api.pastExams.get(examId),
    enabled: !isNew,
  })
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const editable = courses.data?.filter((c) => c.role !== 'viewer') ?? []
  /** The course of a new exam: the one it was opened for until another is chosen. */
  const [newFor, setNewFor] = useState(search.courseId)
  const courseId = isNew ? (newFor ?? editable[0]?.id) : exam.data?.courseId
  const course = courses.data?.find((c) => c.id === courseId)
  usePageTitle(exam.data?.title ?? t('pastExams.new'))
  const [editing, setEditing] = useState(false)

  if (exam.isError) return <ErrorNote error={exam.error} />
  if ((!isNew && !exam.data) || !courses.data) return <SkeletonPage />
  if (!course || (isNew && course.role === 'viewer')) return <Empty>{t('pastExams.noCourse')}</Empty>
  const canEdit = course.role !== 'viewer'
  return (
    <div className="flex flex-col gap-6 px-6 pb-18 pt-10 md:px-12">
      <Link to="/study" className="text-sm font-semibold">
        ← {t('study.title')}
      </Link>
      {isNew || editing ? (
        <ExamForm
          courseId={course.id}
          courses={editable}
          onCourse={setNewFor}
          exam={exam.data}
          onDone={() => setEditing(false)}
        />
      ) : (
        exam.data && (
          <ExamView
            exam={exam.data}
            courseName={course.name}
            canEdit={canEdit}
            onEdit={() => setEditing(true)}
          />
        )
      )}
    </div>
  )
}

function ExamView({
  exam,
  courseName,
  canEdit,
  onEdit,
}: { exam: Exam; courseName: string; canEdit: boolean; onEdit: () => void }) {
  const { t } = useTranslation()
  const examDate = useExamDate()
  const pages = useQuery({
    queryKey: keys.pages.ofCourse(exam.courseId),
    queryFn: () => api.pages.list(exam.courseId),
  })
  const names = lectureNames(pages.data ?? [])
  return (
    <>
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
          <h1 className="m-0 text-[32px] font-extrabold tracking-[-0.02em]">{exam.title}</h1>
          <p className="m-0 text-muted">
            {[courseName, examDate(exam.takenOn), t('pastExams.problems', { count: exam.problems.length })]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        {exam.fileId && (
          <a
            className={btn('secondary', 'sm')}
            href={api.files.url(exam.fileId, true)}
            target="_blank"
            rel="noreferrer"
          >
            {t('pastExams.openFile')}
          </a>
        )}
        {canEdit && (
          <button type="button" className={btn('primary', 'sm')} onClick={onEdit}>
            {t('pastExams.edit')}
          </button>
        )}
      </header>
      <section aria-labelledby="h-exam-problems" className="flex flex-col gap-3">
        <SectionHeader id="h-exam-problems" title={t('pastExams.problemsTitle')} />
        {exam.problems.length === 0 ? (
          <Empty>{t('pastExams.noProblems')}</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {exam.problems.map((p) => (
              <li
                key={p.id}
                aria-label={t('pastExams.problem', { label: p.label })}
                className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[12px] border border-line bg-surface px-4 py-3"
              >
                <span className="min-w-10 font-bold">{p.label}</span>
                <span className="min-w-40 flex-1 text-sm">
                  {p.lectureNumber === null ? (
                    <span className="text-muted">{t('pastExams.noLecture')}</span>
                  ) : (
                    <>
                      <LectureLabel courseId={exam.courseId} n={p.lectureNumber} className="font-semibold" />
                      {names.get(p.lectureNumber) ? ` · ${names.get(p.lectureNumber)}` : ''}
                    </>
                  )}
                </span>
                {p.pageId && (
                  <Link to="/pages/$pageId" params={{ pageId: p.pageId }} className="text-sm">
                    {p.pageTitle}
                  </Link>
                )}
                <CalculatorLink problem={p} courseId={exam.courseId} examId={exam.id} />
                {p.question && (
                  <div className="flex min-w-0 basis-full flex-col gap-2 border-t border-line-soft pt-3 [overflow-wrap:anywhere]">
                    <Markdown text={p.question} />
                    {p.answer && (
                      <details>
                        <summary className="cursor-pointer text-sm font-semibold">
                          {t('pastExams.showAnswer')}
                        </summary>
                        <div className="mt-2 rounded-[10px] border border-line bg-surface-2 px-4 py-3">
                          <Markdown text={p.answer} />
                        </div>
                      </details>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

/** Your own calculator for a problem: calculators are personal, so each student picks theirs. */
function CalculatorLink({
  problem,
  courseId,
  examId,
}: { problem: PastExamProblem; courseId: string; examId: string }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const calculators = useQuery({
    queryKey: keys.calculators,
    queryFn: api.calculators.list,
    select: (rows) =>
      rows
        .filter((c) => !c.archivedAt || c.id === problem.calculator?.id)
        .sort(
          (a, b) =>
            Number(b.courseId === courseId) - Number(a.courseId === courseId) || a.name.localeCompare(b.name),
        ),
  })
  const link = useMutation({
    mutationFn: (calculatorId: string | null) => api.pastExams.linkCalculator(problem.id, calculatorId),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: studyKeys.pastExam(examId) })
      qc.invalidateQueries({ queryKey: studyKeys.pastExams })
    },
  })
  return (
    <div className="flex items-center gap-2">
      {problem.calculator && (
        <Link
          to="/calculators/$calcId"
          params={{ calcId: problem.calculator.id }}
          className="text-sm font-semibold"
        >
          {t('pastExams.openCalculator')}
        </Link>
      )}
      <select
        className={`${inputCls} max-w-56 py-1 text-sm`}
        aria-label={t('pastExams.myCalculator', { label: problem.label })}
        value={problem.calculator?.id ?? ''}
        disabled={link.isPending}
        onChange={(e) => link.mutate(e.target.value || null)}
      >
        <option value="">{t('pastExams.noCalculator')}</option>
        {calculators.data?.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
      {link.isError && <ErrorNote error={link.error} />}
    </div>
  )
}

type Row = {
  key: string
  id?: string
  label: string
  question: string
  answer: string
  lectureNumber: string
  pageId: string
}

function ExamForm({
  courseId,
  courses,
  onCourse,
  exam,
  onDone,
}: {
  courseId: string
  /** The courses a new exam can be added to. */
  courses: Course[]
  onCourse: (id: string) => void
  exam?: Exam
  onDone: () => void
}) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const [title, setTitle] = useState(exam?.title ?? '')
  const [takenOn, setTakenOn] = useState(exam?.takenOn ?? '')
  const [fileId, setFileId] = useState(exam?.fileId ?? '')
  const [rows, setRows] = useState<Row[]>(
    () =>
      exam?.problems.map((p) => ({
        key: p.id,
        id: p.id,
        label: p.label,
        question: p.question,
        answer: p.answer,
        lectureNumber: p.lectureNumber === null ? '' : String(p.lectureNumber),
        pageId: p.pageId ?? '',
      })) ?? [],
  )
  const pages = useQuery({ queryKey: keys.pages.ofCourse(courseId), queryFn: () => api.pages.list(courseId) })
  const files = useQuery({
    queryKey: keys.files.ofCourse(courseId),
    queryFn: () => api.files.list({ courseId }),
  })
  const names = lectureNames(pages.data ?? [])
  const lectures = [...names.keys()].sort((a, b) => a - b)
  const update = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)))
  const addRow = () =>
    setRows((rs) => [
      ...rs,
      {
        key: crypto.randomUUID(),
        label: String(rs.length + 1),
        question: '',
        answer: '',
        lectureNumber: '',
        pageId: '',
      },
    ])

  const input = (): PastExamInput => ({
    title: title.trim(),
    takenOn: takenOn || null,
    fileId: fileId || null,
    problems: rows.map((r) => ({
      id: r.id,
      label: r.label.trim(),
      question: r.question.trim(),
      answer: r.answer.trim(),
      lectureNumber: r.lectureNumber ? Number(r.lectureNumber) : null,
      pageId: r.pageId || null,
    })),
  })
  const save = useMutation({
    mutationFn: () => (exam ? api.pastExams.save(exam.id, input()) : api.pastExams.create(courseId, input())),
    onSuccess: (saved) => {
      qc.setQueryData(studyKeys.pastExam(saved.id), saved)
      qc.invalidateQueries({ queryKey: studyKeys.pastExams })
      if (exam) onDone()
      else navigate({ to: '/study/exams/$examId', params: { examId: saved.id }, replace: true })
    },
  })
  const remove = useMutation({
    mutationFn: () => api.pastExams.remove(exam?.id ?? ''),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: studyKeys.pastExams })
      navigate({ to: '/study' })
    },
  })
  const valid = !!title.trim() && rows.every((r) => r.label.trim())

  return (
    <form
      className="flex flex-col gap-5"
      aria-label={exam ? t('pastExams.edit') : t('pastExams.new')}
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) save.mutate()
      }}
    >
      <h1 className="m-0 text-[32px] font-extrabold tracking-[-0.02em]">
        {exam ? t('pastExams.edit') : t('pastExams.new')}
      </h1>
      <div className="flex flex-wrap gap-4">
        {!exam && (
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
            {t('study.course')}
            <select
              className={inputCls}
              value={courseId}
              onChange={(e) => {
                onCourse(e.target.value)
                // The upload, lectures and example problems are of the course; what was typed stays.
                setFileId('')
                setRows((rs) => rs.map((row) => ({ ...row, lectureNumber: '', pageId: '' })))
              }}
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
          {t('pastExams.examTitle')}
          <input
            className={inputCls}
            value={title}
            maxLength={200}
            placeholder={t('pastExams.titlePlaceholder')}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-[13px] font-semibold text-muted">
          {t('pastExams.takenOn')}
          <input
            className={inputCls}
            type="date"
            value={takenOn}
            onChange={(e) => setTakenOn(e.target.value)}
          />
        </label>
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
          {t('pastExams.file')}
          <select className={inputCls} value={fileId} onChange={(e) => setFileId(e.target.value)}>
            <option value="">{t('pastExams.noFile')}</option>
            {files.data?.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
        <legend className="mb-2 text-xl font-bold">{t('pastExams.problemsTitle')}</legend>
        <p className="m-0 max-w-[720px] text-sm text-muted">{t('pastExams.problemsHint')}</p>
        <p className="m-0 max-w-[720px] text-sm text-muted">
          {t('pastExams.textHint')}{' '}
          {fileId && (
            <a href={api.files.url(fileId, true)} target="_blank" rel="noreferrer">
              {t('pastExams.openToCopy')}
            </a>
          )}
        </p>
        {rows.map((r) => (
          <div
            key={r.key}
            role="group"
            aria-label={t('pastExams.problem', { label: r.label || '?' })}
            className="flex flex-wrap items-end gap-3 rounded-[12px] border border-line bg-surface px-4 py-3"
          >
            <label className="flex w-20 flex-col gap-1 text-[13px] font-semibold text-muted">
              {t('pastExams.label')}
              <input
                className={inputCls}
                value={r.label}
                maxLength={20}
                onChange={(e) => update(r.key, { label: e.target.value })}
              />
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
              {t('pastExams.lecture')}
              <select
                className={inputCls}
                value={r.lectureNumber}
                onChange={(e) => update(r.key, { lectureNumber: e.target.value })}
              >
                <option value="">{t('pastExams.noLecture')}</option>
                {lectures.map((n) => (
                  <option key={n} value={n}>
                    {t('page.lectureNumber', { n })} · {names.get(n)}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-[13px] font-semibold text-muted">
              {t('pastExams.page')}
              <select
                className={inputCls}
                value={r.pageId}
                onChange={(e) => update(r.key, { pageId: e.target.value })}
              >
                <option value="">{t('pastExams.noPage')}</option>
                {pages.data
                  ?.filter((p) => p.type === 'seminar')
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
              </select>
            </label>
            <button
              type="button"
              className={btn('secondary', 'sm')}
              aria-label={t('pastExams.removeProblem', { label: r.label || '?' })}
              onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
            >
              {t('pastExams.remove')}
            </button>
            {(['question', 'answer'] as const).map((part) => (
              <label
                key={part}
                className="flex min-w-0 basis-full flex-col gap-1 text-[13px] font-semibold text-muted"
              >
                {t(`pastExams.${part}`)}
                <textarea
                  className={`${inputCls} min-h-20 w-full resize-y py-2 font-normal [field-sizing:content]`}
                  value={r[part]}
                  maxLength={MAX_PROBLEM_TEXT}
                  onChange={(e) => update(r.key, { [part]: e.target.value })}
                />
              </label>
            ))}
          </div>
        ))}
        <button
          type="button"
          className={`${btn('secondary', 'sm')} self-start`}
          disabled={rows.length >= MAX_EXAM_PROBLEMS}
          onClick={addRow}
        >
          {t('pastExams.addProblem')}
        </button>
      </fieldset>

      {save.isError && <ErrorNote error={save.error} />}
      {remove.isError && <ErrorNote error={remove.error} />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className={btn('primary')} disabled={!valid || save.isPending}>
          {save.isPending && <Spinner />}
          {t('pastExams.save')}
        </button>
        {exam && (
          <button type="button" className={btn('secondary')} onClick={onDone}>
            {t('pastExams.cancel')}
          </button>
        )}
        {exam && (
          <button
            type="button"
            className={`${btn('secondary')} ml-auto`}
            disabled={remove.isPending}
            onClick={async () => {
              if (
                await confirm({
                  title: t('pastExams.confirmDelete', { title: exam.title }),
                  confirmLabel: t('pastExams.delete'),
                  danger: true,
                })
              )
                remove.mutate()
            }}
          >
            {t('pastExams.delete')}
          </button>
        )}
      </div>
    </form>
  )
}
