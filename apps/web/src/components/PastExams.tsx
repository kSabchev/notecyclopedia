import type { PageSummary } from '@nc/shared'
import { examLectures } from '@nc/study'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { studyKeys } from '../lib/queryKeys'
import { SkeletonList } from './feedback'
import { Empty, SectionHeader, btn } from './ui'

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

/**
 * Exam prep's past exams of a course: which lectures they drew on most (counted, no AI), and the exams, each
 * opening its problems. Editors add them.
 */
export function PastExams({
  courseId,
  courseName,
  canEdit,
  pages,
}: {
  courseId: string
  courseName: string
  canEdit: boolean
  pages: PageSummary[]
}) {
  const { t } = useTranslation()
  const examDate = useExamDate()
  const exams = useQuery({
    queryKey: studyKeys.pastExams(courseId),
    queryFn: () => api.pastExams.list(courseId),
    enabled: !!courseId,
  })
  const names = lectureNames(pages)
  const { lectures, untagged } = examLectures(exams.data ?? [])
  const most = lectures[0]?.problems ?? 0
  return (
    <section aria-labelledby="h-past-exams" className="flex flex-col gap-4">
      <SectionHeader
        id="h-past-exams"
        title={courseName ? `${t('pastExams.title')} · ${courseName}` : t('pastExams.title')}
        action={
          canEdit && (
            <Link to="/study/exams/$examId" params={{ examId: 'new' }} search={{ courseId }}>
              {t('pastExams.add')}
            </Link>
          )
        }
      />
      {exams.isPending && <SkeletonList rows={2} />}
      {exams.data?.length === 0 && <Empty>{canEdit ? t('pastExams.noneEditor') : t('pastExams.none')}</Empty>}
      {!!exams.data?.length && (
        <div className="grid items-start gap-6 lg:grid-cols-2">
          <div className="flex flex-col gap-2" role="group" aria-labelledby="h-drew-on">
            <h3 id="h-drew-on" className="m-0 text-base font-bold">
              {t('pastExams.drewOn')}
            </h3>
            {lectures.length === 0 ? (
              <p className="m-0 text-sm text-muted">{t('pastExams.noneTagged')}</p>
            ) : (
              <ol className="m-0 flex list-none flex-col gap-2 p-0">
                {lectures.map((l) => {
                  const name = names.get(l.lectureNumber)
                  const label = `${t('page.lectureNumber', { n: l.lectureNumber })}${name ? ` · ${name}` : ''}`
                  return (
                    <li key={l.lectureNumber} aria-label={label} className="flex flex-col gap-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-semibold">{label}</span>
                        <span className="text-muted">
                          {t('pastExams.count', {
                            count: l.problems,
                            exams: l.exams,
                            total: exams.data.length,
                          })}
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
                })}
              </ol>
            )}
            {untagged > 0 && (
              <p className="m-0 text-xs text-muted">{t('pastExams.untagged', { count: untagged })}</p>
            )}
          </div>
          <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t('pastExams.list')}>
            {exams.data.map((e) => (
              <li
                key={e.id}
                className="flex flex-wrap items-center gap-3 rounded-[12px] border border-line bg-surface px-4 py-3"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <Link to="/study/exams/$examId" params={{ examId: e.id }} className="font-semibold">
                    {e.title}
                  </Link>
                  <span className="text-xs text-muted">
                    {[examDate(e.takenOn), t('pastExams.problems', { count: e.problems.length })]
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
        </div>
      )}
    </section>
  )
}
