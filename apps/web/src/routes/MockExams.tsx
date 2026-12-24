import { MOCK_EXAM_COUNTS, MOCK_EXAM_MINUTES, type MockExamSummary } from '@nc/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ExamScore, useLecturesLabel } from '../components/ExamScore'
import { SkeletonList, usePageTitle } from '../components/feedback'
import { Button, Empty, ErrorNote, SectionHeader, inputCls } from '../components/ui'
import { api } from '../lib/api'
import { formatCost, timeAgo } from '../lib/format'
import { keys, studyKeys } from '../lib/queryKeys'

/** Timed mock exams: start one from your saved questions and calculators, and go back to earlier ones. */
export function MockExams() {
  const { t } = useTranslation()
  usePageTitle(t('mockExam.title'))
  const navigate = useNavigate()
  const qc = useQueryClient()
  const search = useSearch({ from: '/app/study/mock' })
  const courses = useQuery({ queryKey: keys.courses, queryFn: api.courses.list })
  const courseId = search.courseId ?? courses.data?.[0]?.id ?? ''
  const options = useQuery({
    queryKey: studyKeys.mockOptions(courseId),
    queryFn: () => api.mockExams.options(courseId),
    enabled: !!courseId,
    // Questions may have been saved or shared a moment ago.
    staleTime: 0,
  })
  const exams = useQuery({ queryKey: studyKeys.mockExams, queryFn: api.mockExams.list })
  /** Lectures left out; empty means the whole course. */
  const [excluded, setExcluded] = useState<number[]>([])
  const [count, setCount] = useState<number>(10)
  const [minutes, setMinutes] = useState<number | null>(null)
  const time = minutes ?? count * MOCK_EXAM_MINUTES.perQuestion

  const lectures = options.data?.lectures ?? []
  const numbered = lectures.flatMap((l) => (l.lectureNumber === null ? [] : [l.lectureNumber]))
  const chosen = numbered.filter((n) => !excluded.includes(n))
  // Questions of pages without a lecture are part of the whole course only.
  const whole = chosen.length === numbered.length
  const inScope = lectures.filter((l) =>
    l.lectureNumber === null ? whole : chosen.includes(l.lectureNumber),
  )
  const available = inScope.reduce((n, l) => n + l.questions + l.pastExamQuestions + l.calculators, 0)
  const drawn = Math.min(count, available)
  const cost = options.data?.costPerQuestion

  const start = useMutation({
    mutationFn: () =>
      api.mockExams.start({ courseId, lectures: whole ? null : chosen, count, minutes: time }),
    onSuccess: (exam) => {
      qc.setQueryData(studyKeys.mockExam(exam.id), exam)
      qc.invalidateQueries({ queryKey: studyKeys.mockExams })
      navigate({ to: '/study/mock/$mockId', params: { mockId: exam.id } })
    },
  })
  const lecturesLabel = useLecturesLabel()
  const courseName = (id: string) => courses.data?.find((c) => c.id === id)?.name ?? ''
  const label = 'flex flex-col gap-1 text-[13px] font-semibold text-muted'

  return (
    <div className="flex flex-col gap-8 px-6 pb-18 pt-10 md:px-12">
      <header className="flex flex-col gap-2">
        <Link to="/study" className="text-sm font-semibold">
          ← {t('study.title')}
        </Link>
        <h1 className="m-0 text-[36px] font-extrabold tracking-[-0.02em]">{t('mockExam.title')}</h1>
        <p className="m-0 max-w-[640px] text-muted">{t('mockExam.intro')}</p>
      </header>

      <form
        aria-label={t('mockExam.new')}
        className="flex flex-col gap-4 rounded-[14px] border border-line bg-surface p-5"
        onSubmit={(e) => {
          e.preventDefault()
          if (drawn && !start.isPending) start.mutate()
        }}
      >
        <div className="flex flex-wrap gap-4">
          <label className={`${label} min-w-48 flex-1`}>
            {t('study.course')}
            <select
              className={inputCls}
              value={courseId}
              onChange={(e) => {
                setExcluded([])
                navigate({ to: '/study/mock', search: { courseId: e.target.value }, replace: true })
              }}
            >
              {courses.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t('mockExam.count')}
            <select className={inputCls} value={count} onChange={(e) => setCount(Number(e.target.value))}>
              {MOCK_EXAM_COUNTS.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <label className={`${label} w-32`}>
            {t('mockExam.minutes')}
            <input
              type="number"
              className={inputCls}
              required
              min={MOCK_EXAM_MINUTES.min}
              max={MOCK_EXAM_MINUTES.max}
              value={time || ''}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </label>
        </div>
        {options.isPending && !!courseId && <SkeletonList rows={2} />}
        {numbered.length > 0 && (
          <fieldset className="m-0 flex flex-col gap-1 border-0 p-0">
            <legend className="mb-1 p-0 text-[13px] font-semibold text-muted">{t('mockExam.scope')}</legend>
            {lectures.map((l) => (
              <label
                key={l.lectureNumber ?? 'none'}
                className="flex min-h-9 flex-wrap items-center gap-x-2.5 text-sm"
              >
                <input
                  type="checkbox"
                  className="h-[18px] w-[18px] accent-accent"
                  checked={l.lectureNumber === null ? whole : chosen.includes(l.lectureNumber)}
                  disabled={l.lectureNumber === null}
                  onChange={(e) => {
                    const n = l.lectureNumber as number
                    setExcluded((x) => (e.target.checked ? x.filter((v) => v !== n) : [...x, n]))
                  }}
                />
                <span className="font-semibold">
                  {l.lectureNumber === null
                    ? t('picks.noLecture')
                    : t('page.lectureNumber', { n: l.lectureNumber })}
                </span>
                <span className="text-muted">
                  {[
                    ...(l.questions ? [t('mockExam.questions', { count: l.questions })] : []),
                    ...(l.pastExamQuestions ? [t('mockExam.pastAsked', { count: l.pastExamQuestions })] : []),
                    ...(l.calculators ? [t('mockExam.calculations', { count: l.calculators })] : []),
                    ...(l.pastExamProblems ? [t('mockExam.pastExam', { count: l.pastExamProblems })] : []),
                  ].join(' · ')}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {options.data && (
          <p role="status" className="m-0 text-sm text-muted">
            {!available
              ? t('mockExam.nothing')
              : drawn < count
                ? t('mockExam.fewer', { count: drawn })
                : t('mockExam.enough', { count: drawn, available })}{' '}
            {drawn > 0 &&
              (!options.data.aiConfigured
                ? t('mockExam.noAi')
                : cost == null
                  ? t('mockExam.costUnknown')
                  : t('mockExam.cost', { cost: formatCost(cost * drawn) }))}
          </p>
        )}
        <ErrorNote error={options.error ?? start.error} />
        <Button
          type="submit"
          variant="primary"
          className="self-start"
          disabled={!drawn}
          busy={start.isPending}
        >
          {t('mockExam.start')}
        </Button>
      </form>

      <section aria-labelledby="mock-list" className="flex flex-col gap-3">
        <SectionHeader id="mock-list" title={t('mockExam.yours')} />
        {exams.isPending && <SkeletonList rows={2} />}
        <ErrorNote error={exams.error} />
        {exams.data?.length === 0 && <Empty>{t('mockExam.none')}</Empty>}
        {!!exams.data?.length && (
          <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
            {exams.data.map((exam) => (
              <li key={exam.id} className="border-b border-line-soft last:border-b-0">
                <Link
                  to="/study/mock/$mockId"
                  params={{ mockId: exam.id }}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 text-ink no-underline hover:bg-surface-2"
                >
                  <span className="min-w-0 flex-[1_1_200px] font-semibold [overflow-wrap:anywhere]">
                    {courseName(exam.courseId)}{' '}
                    <span className="font-normal text-muted">· {lecturesLabel(exam.lectures)}</span>
                  </span>
                  <span className="text-sm text-muted">{timeAgo(exam.startedAt)}</span>
                  <ExamState exam={exam} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function ExamState({ exam }: { exam: MockExamSummary }) {
  const { t } = useTranslation()
  if (!exam.submittedAt)
    return <span className="text-sm font-semibold text-accent">{t('mockExam.inProgress')}</span>
  return <ExamScore score={exam.score} />
}
