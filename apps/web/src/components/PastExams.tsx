import type { Course, PageSummary } from '@nc/shared'
import type { PastExamsOfCourse } from '@nc/study'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { studyKeys } from '../lib/queryKeys'
import { SkeletonList } from './feedback'
import { Empty, ErrorNote, SectionHeader, btn } from './ui'

/** Each lecture number's name: its lecture page's title, else the first page with that number. */
export function lectureNames(pages: Pick<PageSummary, 'title' | 'type' | 'lectureNumber'>[]) {
  const names = new Map<number, string>()
  for (const p of [...pages].sort((a, b) => Number(b.type === 'lecture') - Number(a.type === 'lecture')))
    if (p.lectureNumber !== null && !names.has(p.lectureNumber)) names.set(p.lectureNumber, p.title)
  return names
}

/** "June 2025" style, or nothing. */
export function useExamDate() {
  const { i18n } = useTranslation()
  return (date: string | null) =>
    date
      ? new Date(`${date}T12:00:00Z`).toLocaleDateString(i18n.language, {
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'UTC',
        })
      : null
}

/** Lectures shown before the rest are asked for. */
const TOP_LECTURES = 5
/** Up to this many courses are shown open. */
const OPEN_COURSES = 3

/**
 * Exam prep's past exams, for all your courses: which lectures each course's exams drew on most (counted, no AI), and
 * the exams, each opening its problems. Editors add them.
 */
export function PastExams({ courses }: { courses: Course[] }) {
  const { t } = useTranslation()
  const overview = useQuery({ queryKey: studyKeys.pastExams, queryFn: api.pastExams.overview })
  const canAdd = courses.some((c) => c.role !== 'viewer')
  // In the order of your courses.
  const groups = courses.flatMap((course) => {
    const own = overview.data?.find((o) => o.courseId === course.id)
    return own ? [{ course, own }] : []
  })
  return (
    <section aria-labelledby="h-past-exams" className="flex flex-col gap-4">
      <SectionHeader
        id="h-past-exams"
        title={t('pastExams.title')}
        action={
          canAdd && (
            <Link to="/study/exams/$examId" params={{ examId: 'new' }}>
              {t('pastExams.add')}
            </Link>
          )
        }
      />
      <ErrorNote error={overview.error} />
      {overview.isPending && <SkeletonList rows={2} />}
      {overview.data && !groups.length && (
        <Empty>{canAdd ? t('pastExams.noneEditor') : t('pastExams.none')}</Empty>
      )}
      {groups.map(({ course, own }) => (
        <CourseExams key={course.id} course={course} own={own} open={groups.length <= OPEN_COURSES} />
      ))}
    </section>
  )
}

function CourseExams({ course, own, open }: { course: Course; own: PastExamsOfCourse; open: boolean }) {
  const { t } = useTranslation()
  const examDate = useExamDate()
  const id = useId()
  const problems = own.exams.reduce((n, e) => n + e.problems, 0)
  const most = own.lectures[0]?.problems ?? 0
  const row = (l: PastExamsOfCourse['lectures'][number]) => {
    const label = `${t('page.lectureNumber', { n: l.lectureNumber })}${l.title ? ` · ${l.title}` : ''}`
    return (
      <li key={l.lectureNumber} aria-label={label} className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-sm">
          <span className="min-w-0 font-semibold [overflow-wrap:anywhere]">{label}</span>
          <span className="text-muted">
            {t('pastExams.count', { count: l.problems, exams: l.exams, total: own.exams.length })}
          </span>
        </div>
        <div className="h-2 rounded-full bg-line-soft" aria-hidden="true">
          <div
            className="h-2 rounded-full bg-accent"
            style={{ width: `${Math.max(4, (l.problems / most) * 100)}%` }}
          />
        </div>
      </li>
    )
  }
  const list = 'm-0 flex list-none flex-col gap-2 p-0'
  return (
    <details open={open} aria-label={course.name} className="rounded-[12px] border border-line bg-surface">
      <summary className="cursor-pointer px-5 py-3.5">
        <span className="ml-1 inline-flex max-w-[calc(100%-1.5rem)] flex-wrap items-baseline gap-x-2.5 align-top">
          <h3 className="m-0 min-w-0 text-base font-bold [overflow-wrap:anywhere]">
            <span
              className="mr-2.5 inline-block h-2 w-2 rounded-[2px] align-middle"
              style={{ background: course.color }}
            />
            {course.name}
          </h3>
          <span className="text-sm text-muted">
            {t('pastExams.exams', { count: own.exams.length })} ·{' '}
            {t('pastExams.problems', { count: problems })}
          </span>
        </span>
      </summary>
      <div className="grid items-start gap-6 border-t border-line px-5 py-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-2" role="group" aria-labelledby={`${id}-drew-on`}>
          <h4 id={`${id}-drew-on`} className="m-0 text-sm font-semibold text-muted">
            {t('pastExams.drewOn')}
          </h4>
          {own.lectures.length === 0 ? (
            <p className="m-0 text-sm text-muted">{t('pastExams.noneTagged')}</p>
          ) : (
            <ol className={list}>{own.lectures.slice(0, TOP_LECTURES).map(row)}</ol>
          )}
          {own.lectures.length > TOP_LECTURES && (
            <details>
              <summary className="cursor-pointer py-1 text-sm font-semibold">
                {t('pastExams.moreLectures', { count: own.lectures.length - TOP_LECTURES })}
              </summary>
              <ol className={`${list} pt-2`}>{own.lectures.slice(TOP_LECTURES).map(row)}</ol>
            </details>
          )}
          {own.untagged > 0 && (
            <p className="m-0 text-xs text-muted">{t('pastExams.untagged', { count: own.untagged })}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <h4 id={`${id}-exams`} className="m-0 text-sm font-semibold text-muted">
            {t('pastExams.list')}
          </h4>
          <ul className="m-0 flex list-none flex-col p-0" aria-labelledby={`${id}-exams`}>
            {own.exams.map((e, i) => (
              <li
                key={e.id}
                className={`flex flex-wrap items-center gap-3 pb-2.5 ${i ? 'border-t border-line-soft pt-2.5' : ''}`}
              >
                <div className="flex min-w-0 flex-[1_1_180px] flex-col">
                  <Link
                    to="/study/exams/$examId"
                    params={{ examId: e.id }}
                    className="font-semibold [overflow-wrap:anywhere]"
                  >
                    {e.title}
                  </Link>
                  <span className="text-xs text-muted">
                    {[
                      examDate(e.takenOn),
                      t('pastExams.problems', { count: e.problems }),
                      e.withText > 0 && t('pastExams.withText', { count: e.withText }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                </div>
                {e.fileId && (
                  <a
                    className={btn('secondary', 'sm')}
                    href={api.files.url(e.fileId, true)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('pastExams.openFile')}
                  </a>
                )}
              </li>
            ))}
          </ul>
          {course.role !== 'viewer' && (
            <Link
              to="/study/exams/$examId"
              params={{ examId: 'new' }}
              search={{ courseId: course.id }}
              className="self-start text-sm font-semibold"
              aria-label={t('pastExams.addTo', { course: course.name })}
            >
              {t('pastExams.add')}
            </Link>
          )}
        </div>
      </div>
    </details>
  )
}
