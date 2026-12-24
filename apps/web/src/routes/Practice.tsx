import { type LectureQuiz, QUIZ_FILTERS, type QuizFilter, type QuizQuestion } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useDeferredValue, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CourseProgressView } from '../components/CourseProgress'
import { CourseQuestionControls, WriteCourseQuestion } from '../components/CourseQuestions'
import { useConfirm } from '../components/FeedbackProvider'
import { Markdown } from '../components/Markdown'
import { PracticeProblems, TodaysQuestion } from '../components/PractiseParts'
import { NotesChanged, QuizRound } from '../components/QuizRound'
import { StudyPicks } from '../components/StudyPicks'
import { SkeletonList, Spinner, usePageTitle } from '../components/feedback'
import { Empty, ErrorNote, SectionHeader, btn, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { invalidateQuiz, keys, studyKeys } from '../lib/queryKeys'

export interface PracticeSearch {
  courseId?: string
  lecture?: number
}

/**
 * Practise: one place for what to practise now. Saved questions (lecture quizzes and daily questions) in rounds
 * without AI, *Not yet* first, mixed from the whole course or from one lecture; today's daily question; practice
 * problems from the course's calculators; and the saved questions listed by lecture to look through, search, and
 * delete bad ones.
 */
export function Practice() {
  const { t } = useTranslation()
  usePageTitle(t('practice.title'))
  const search = useSearch({ from: '/app/practise' })
  const navigate = useNavigate()
  const qc = useQueryClient()
  const confirm = useConfirm()
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const stats = useQuery({ queryKey: studyKeys.quizStats, queryFn: api.lectures.quizStats })
  const courseId = search.courseId ?? courses.data?.[0]?.id ?? ''
  const canEdit = !!courseId && courses.data?.find((c) => c.id === courseId)?.role !== 'viewer'
  const lecture = search.lecture
  const lectures = (stats.data ?? [])
    .filter((s) => s.courseId === courseId)
    .sort((a, b) => a.lectureNumber - b.lectureNumber)
  const setScope = (next: PracticeSearch) =>
    navigate({ to: '/practise', search: { courseId, lecture, ...next }, replace: true })

  const [filter, setFilter] = useState<QuizFilter>('all')
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)
  const questions = useQuery({
    queryKey: studyKeys.quizQuestionList(courseId, lecture ?? null, filter, deferredQuery.trim()),
    queryFn: () => api.lectures.questions(courseId, { lectureNumber: lecture, filter, q: deferredQuery }),
    enabled: !!courseId,
  })

  const [round, setRound] = useState<{ quiz: LectureQuiz; n: number } | null>(null)
  // A round of the chosen course and lecture, or of a suggestion's (which also becomes the chosen one).
  const practise = useMutation({
    mutationFn: (scope?: { courseId: string; lecture: number | undefined }) =>
      api.lectures.practice(scope?.courseId ?? courseId, (scope ? scope.lecture : lecture) ?? null),
    onSuccess: (quiz) => {
      setRound((r) => ({ quiz, n: (r?.n ?? 0) + 1 }))
      // Started from further down (progress) or a suggestion: bring the round into view.
      requestAnimationFrame(() =>
        document.getElementById('practice-round')?.scrollIntoView({ block: 'start' }),
      )
    },
  })
  // Practice problems of the chosen lecture, once its list has re-rendered.
  const showProblems = () =>
    requestAnimationFrame(() =>
      document.getElementById('practice-problems')?.scrollIntoView({ block: 'start' }),
    )
  const remove = useMutation({
    mutationFn: api.lectures.deleteQuestion,
    onSuccess: () => {
      invalidateQuiz(qc)
    },
  })

  const [shown, setShown] = useState<string[]>([])
  const groups = new Map<number | null, QuizQuestion[]>()
  for (const q of questions.data ?? [])
    groups.set(q.lectureNumber, [...(groups.get(q.lectureNumber) ?? []), q])
  const saved = lectures.reduce((n, s) => n + s.saved, 0)
  const toRevisit = lectures.reduce((n, s) => n + s.toRevisit, 0)
  const ratingLabel = (q: QuizQuestion) =>
    q.rating === 'got' ? t('lectures.gotIt') : q.rating === 'missed' ? t('lectures.notYet') : null

  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      <header className="flex flex-col gap-2">
        <h1 className="m-0 text-[36px] font-extrabold tracking-[-0.02em]">{t('practice.title')}</h1>
        <p className="m-0 max-w-[640px] text-muted">{t('practice.intro')}</p>
      </header>

      <StudyPicks
        onPractise={(pickCourse, pickLecture, problems) => {
          setScope({ courseId: pickCourse, lecture: pickLecture })
          if (problems) showProblems()
          else practise.mutate({ courseId: pickCourse, lecture: pickLecture })
        }}
      />

      <section
        id="practice-round"
        aria-label={t('practice.round')}
        className="flex scroll-mt-20 flex-col gap-4"
      >
        <div className="flex flex-wrap items-end gap-4">
          <label className="flex min-w-48 flex-col gap-1 text-[13px] font-semibold text-muted">
            {t('study.course')}
            <select
              className={inputCls}
              value={courseId}
              onChange={(e) => {
                setRound(null)
                setScope({ courseId: e.target.value, lecture: undefined })
              }}
            >
              {courses.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-40 flex-col gap-1 text-[13px] font-semibold text-muted">
            {t('practice.lecture')}
            <select
              className={inputCls}
              value={lecture ?? ''}
              onChange={(e) => {
                setRound(null)
                setScope({ lecture: e.target.value ? Number(e.target.value) : undefined })
              }}
            >
              <option value="">{t('practice.allLectures')}</option>
              {lectures.map((s) => (
                <option key={s.lectureNumber} value={s.lectureNumber}>
                  {t('page.lectureNumber', { n: s.lectureNumber })}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            className={btn('primary')}
            disabled={!courseId || !saved || practise.isPending}
            onClick={() => practise.mutate()}
          >
            {practise.isPending && <Spinner />}
            {t('practice.start')}
          </button>
          {saved > 0 && (
            <span className="pb-2 text-sm text-muted">
              {t('lectures.quizSaved', { saved, revisit: toRevisit })}
            </span>
          )}
        </div>
        <ErrorNote error={practise.error} />
        {round &&
          (round.quiz.questions.length ? (
            <QuizRound
              key={round.n}
              quiz={round.quiz}
              title={t('practice.roundTitle')}
              actions={
                <>
                  <button
                    type="button"
                    className={btn('secondary', 'sm')}
                    disabled={practise.isPending}
                    onClick={() => practise.mutate()}
                  >
                    {t('practice.next')}
                  </button>
                  <button type="button" className={btn('ghost', 'sm')} onClick={() => setRound(null)}>
                    {t('lectures.quizClose')}
                  </button>
                </>
              }
            />
          ) : (
            <Empty>{t('practice.nothingDue')}</Empty>
          ))}
      </section>

      <div className="grid items-start gap-8 lg:grid-cols-2">
        <TodaysQuestion />
        {courseId && <PracticeProblems courseId={courseId} lecture={lecture} />}
      </div>

      {courseId && (
        <CourseProgressView
          courseId={courseId}
          onPractise={(n, problems) => {
            setRound(null)
            setScope({ lecture: n })
            if (problems) showProblems()
            else practise.mutate({ courseId, lecture: n })
          }}
        />
      )}

      <section aria-labelledby="practice-bank" className="flex flex-col gap-4">
        <SectionHeader id="practice-bank" title={t('practice.bank')} />
        {canEdit && <WriteCourseQuestion courseId={courseId} lecture={lecture} />}
        <div className="flex flex-wrap items-center gap-3">
          <fieldset className="m-0 flex flex-wrap gap-2 border-0 p-0">
            <legend className="sr-only">{t('practice.show')}</legend>
            {QUIZ_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                className={`min-h-9 cursor-pointer rounded-full border px-3 text-sm font-semibold ${filter === f ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-transparent text-muted'}`}
                onClick={() => setFilter(f)}
              >
                {t(`practice.filter.${f}`)}
              </button>
            ))}
          </fieldset>
          <input
            type="search"
            aria-label={t('practice.search')}
            placeholder={t('practice.search')}
            className={`${inputCls} min-w-48 flex-1`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <ErrorNote error={questions.error ?? remove.error} />
        {questions.isPending && !!courseId ? (
          <SkeletonList />
        ) : !questions.data?.length ? (
          <Empty>{saved ? t('practice.noneMatch') : t('practice.none')}</Empty>
        ) : (
          [...groups.entries()].map(([n, list]) => (
            <div key={n ?? 'none'} className="flex flex-col gap-2">
              <h3 className="m-0 text-xs font-semibold uppercase tracking-[0.06em] text-muted">
                {n === null ? t('practice.noLecture') : t('page.lectureNumber', { n })}
              </h3>
              <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
                {list.map((q, i) => (
                  <li
                    key={q.id}
                    aria-label={q.question}
                    className={`flex flex-col gap-2 px-4 py-3 ${i ? 'border-t border-line' : ''}`}
                  >
                    <Markdown text={q.question} />
                    {shown.includes(q.id) && (
                      <div className="rounded-[10px] border border-line bg-surface-2 px-3 py-2">
                        <Markdown text={q.answer} />
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                      <Link to="/pages/$pageId" params={{ pageId: q.pageId }} className="font-semibold">
                        {q.nodeId ? `${q.pageTitle} › ${q.section}` : q.pageTitle}
                      </Link>
                      {q.daily && (
                        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                          {t('practice.daily')}
                        </span>
                      )}
                      {q.courseQuestionId && (
                        <span className="rounded-md bg-accent-soft px-2 py-0.5 font-semibold text-accent">
                          {t('courseQuestions.badge')}
                        </span>
                      )}
                      {q.notesChanged && <NotesChanged />}
                      {ratingLabel(q) && (
                        <span className="rounded-md bg-line-soft px-2 py-0.5 font-semibold">
                          {ratingLabel(q)}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-expanded={shown.includes(q.id)}
                        className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-accent"
                        onClick={() =>
                          setShown((s) => (s.includes(q.id) ? s.filter((x) => x !== q.id) : [...s, q.id]))
                        }
                      >
                        {shown.includes(q.id) ? t('quickCheck.hide') : t('quickCheck.show')}
                      </button>
                      {canEdit && <CourseQuestionControls question={q} />}
                      {/* A course question is its editors' to remove. */}
                      {!q.courseQuestionId && (
                        <button
                          type="button"
                          className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-danger"
                          disabled={remove.isPending}
                          onClick={async () => {
                            const ok = await confirm({
                              title: t('practice.confirmDelete'),
                              confirmLabel: t('practice.delete'),
                              danger: true,
                            })
                            if (ok) remove.mutate(q.id)
                          }}
                        >
                          {t('practice.delete')}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </section>
    </div>
  )
}
