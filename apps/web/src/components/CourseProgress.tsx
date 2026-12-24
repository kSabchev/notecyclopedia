import type { LectureProgress } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { timeAgo } from '../lib/format'
import { studyKeys } from '../lib/queryKeys'
import { ExamScore, useLecturesLabel } from './ExamScore'
import { Markdown } from './Markdown'
import { SkeletonList } from './feedback'
import { ErrorNote, SectionHeader, btn } from './ui'

/**
 * Your progress in the chosen course, on Practise: how each lecture stands, the questions you keep missing, and the
 * lectures you have not practised. From your own ratings and attempts, without AI; only you see it.
 */
export function CourseProgressView({
  courseId,
  onPractise,
}: {
  courseId: string
  /** `problems` when the lecture has no saved questions, only practice problems. */
  onPractise: (lecture: number | undefined, problems: boolean) => void
}) {
  const { t } = useTranslation()
  const progress = useQuery({
    queryKey: studyKeys.progress(courseId),
    queryFn: () => api.study.progress(courseId),
  })
  const data = progress.data
  const lecturesLabel = useLecturesLabel()
  const lectureName = (n: number | null) =>
    n === null ? t('picks.noLecture') : t('page.lectureNumber', { n })
  return (
    <section aria-labelledby="practise-progress" className="flex flex-col gap-3">
      <SectionHeader id="practise-progress" title={t('progress.title')} />
      <p className="m-0 -mt-1 text-sm text-muted">{t('progress.why')}</p>
      {progress.isPending && <SkeletonList rows={2} />}
      <ErrorNote error={progress.error} />
      {data && !data.lectures.length && <p className="m-0 text-sm text-muted">{t('progress.none')}</p>}
      {!!data?.lectures.length && (
        <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
          {data.lectures.map((l) => (
            <li
              key={l.lectureNumber ?? 'none'}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft px-4 py-3 last:border-b-0"
            >
              <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
                <span className="font-semibold">
                  {lectureName(l.lectureNumber)}
                  {l.trend && <Trend trend={l.trend} />}
                </span>
                <span className="text-sm text-muted">{counts(t, l)}</span>
              </div>
              <button
                type="button"
                aria-label={`${t('practise.goPractise')}: ${lectureName(l.lectureNumber)}`}
                className={btn('secondary', 'sm')}
                onClick={() =>
                  onPractise(l.lectureNumber ?? undefined, l.notYet + l.gotIt + l.notRated === 0)
                }
              >
                {t('practise.goPractise')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {!!data?.recurring.length && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[15px] font-bold">{t('progress.recurring')}</h3>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {data.recurring.map((m) => (
              <li
                key={m.id}
                className="flex flex-col gap-1 rounded-[10px] border border-line bg-surface px-4 py-3"
              >
                <Markdown text={m.question} />
                <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted">
                  {t('progress.misses', { count: m.misses })}
                  <Link
                    to="/pages/$pageId"
                    params={{ pageId: m.pageId }}
                    hash={m.nodeId ?? undefined}
                    className="font-semibold [overflow-wrap:anywhere]"
                  >
                    {m.pageTitle}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!data?.mockExams.length && (
        <div className="flex flex-col gap-2">
          <h3 className="m-0 text-[15px] font-bold">{t('mockExam.title')}</h3>
          <p className="m-0 text-sm text-muted">{t('mockExam.inProgressNote')}</p>
          <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
            {data.mockExams.map((exam) => (
              <li
                key={exam.id}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line-soft px-4 py-3 last:border-b-0"
              >
                <Link to="/study/mock/$mockId" params={{ mockId: exam.id }} className="font-semibold">
                  {timeAgo(exam.submittedAt ?? exam.startedAt)}
                </Link>
                <span className="text-sm text-muted">{lecturesLabel(exam.lectures)}</span>
                <ExamScore score={exam.score} />
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!data?.neverPractised.length && (
        <p className="m-0 text-sm text-muted">
          {t('progress.neverPractised', {
            lectures: data.neverPractised.map((n) => t('page.lectureNumber', { n })).join(', '),
          })}
        </p>
      )}
    </section>
  )
}

function counts(t: (key: string, o?: Record<string, unknown>) => string, l: LectureProgress) {
  const questions = l.notYet + l.gotIt + l.notRated > 0
  const parts = [
    ...(questions
      ? [
          t('progress.notYet', { count: l.notYet }),
          t('progress.gotIt', { count: l.gotIt }),
          t('progress.notRated', { count: l.notRated }),
        ]
      : []),
    ...(l.recurring ? [t('progress.recurringCount', { count: l.recurring })] : []),
    ...(l.practiceTried ? [t('progress.practice', { right: l.practiceRight, count: l.practiceTried })] : []),
  ]
  return parts.length ? parts.join(' · ') : t('progress.practiceEarlier')
}

function Trend({ trend }: { trend: 'up' | 'down' | 'steady' }) {
  const { t } = useTranslation()
  const tone = trend === 'up' ? 'text-ok' : trend === 'down' ? 'text-danger' : 'text-muted'
  const arrow = trend === 'up' ? '↑' : trend === 'down' ? '↓' : '→'
  return (
    <span className={`ml-2 text-sm font-semibold ${tone}`}>
      <span aria-hidden="true">{arrow} </span>
      {t(`progress.trend.${trend}`)}
    </span>
  )
}
