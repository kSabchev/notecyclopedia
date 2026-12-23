import type { StudyPick } from '@nc/shared'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useDayLabel } from '../lib/format'
import { useLectureExtras } from '../lib/lectures'
import { lectureAnchor } from '../lib/links'
import { studyKeys } from '../lib/queryKeys'
import { SkeletonList } from './feedback'
import { ErrorNote, SectionHeader, btn } from './ui'

/**
 * Today's suggestions, on Home and Practise: a few lectures to work on, each saying why (missed more than once,
 * marked *Not yet*, due again, never tried, an exam ahead). Worked out from your own ratings and plans when the
 * screen opens, without AI; never a reminder. Ratings and plan changes refresh it (lib/queryKeys).
 */
export function StudyPicks({
  onPractise,
  quietWhenEmpty = false,
  limit,
}: {
  /** On Practise: start a round of the lecture here, instead of linking to Practise. */
  /** On Practise: start practising here; `problems` for a lecture to practise with its calculator problems. */
  onPractise?: (courseId: string, lecture: number | undefined, problems: boolean) => void
  /** On Home: show nothing at all when there is nothing to suggest. */
  quietWhenEmpty?: boolean
  /** On Home: show only the first few, with a link to the rest on Practise. */
  limit?: number
}) {
  const { t } = useTranslation()
  const picks = useQuery({ queryKey: studyKeys.picks, queryFn: api.study.picks })
  if (quietWhenEmpty && (picks.isPending || picks.error || !picks.data?.length)) return null
  const shown = limit === undefined ? picks.data : picks.data?.slice(0, limit)
  const more = (picks.data?.length ?? 0) - (shown?.length ?? 0)
  return (
    <section aria-labelledby="study-picks" className="flex flex-col gap-3">
      <SectionHeader
        id="study-picks"
        title={t('picks.title')}
        action={more > 0 && <Link to="/practise">{t('picks.more', { count: more })}</Link>}
      />
      <p className="m-0 -mt-1 text-sm text-muted">{t('picks.why')}</p>
      {picks.isPending && <SkeletonList rows={2} />}
      <ErrorNote error={picks.error} />
      {picks.data?.length === 0 && <p className="m-0 text-sm text-muted">{t('picks.none')}</p>}
      {!!shown?.length && (
        <ul className="m-0 flex list-none flex-col rounded-[12px] border border-line bg-surface p-0">
          {shown.map((pick) => (
            <PickRow key={`${pick.courseId}#${pick.lectureNumber}`} pick={pick} onPractise={onPractise} />
          ))}
        </ul>
      )}
    </section>
  )
}

function PickRow({
  pick,
  onPractise,
}: {
  pick: StudyPick
  onPractise?: (courseId: string, lecture: number | undefined, problems: boolean) => void
}) {
  const { t } = useTranslation()
  const dayLabel = useDayLabel('short')
  const lecture = pick.lectureNumber ?? undefined
  const title = lecture === undefined ? t('picks.noLecture') : t('page.lectureNumber', { n: lecture })
  const practises = pick.kind !== 'unpractised' && pick.kind !== 'start'
  const label = `${t('practise.goPractise')}: ${title}, ${pick.courseName}`
  const extras = useLectureExtras()
  // The lecture card (with its original and Quiz me) when the original is uploaded, else its first page.
  const open =
    lecture !== undefined && extras.original(pick.courseId, lecture) ? (
      <Link to="/lectures" hash={lectureAnchor(pick.courseId, lecture)} className="text-sm font-semibold">
        {t('picks.openLecture')}
      </Link>
    ) : (
      pick.pageId && (
        <Link to="/pages/$pageId" params={{ pageId: pick.pageId }} className="text-sm font-semibold">
          {t('picks.openLecture')}
        </Link>
      )
    )
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft px-4 py-3 last:border-b-0">
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-0.5">
        <span className="font-semibold">
          {title} <span className="font-normal text-muted">· {pick.courseName}</span>
        </span>
        <span className="text-sm text-muted">
          {t(`picks.reason.${pick.kind}`, { count: pick.count })}
          {pick.examDate && ` ${t('picks.exam', { date: dayLabel(pick.examDate) })}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {practises &&
          (onPractise ? (
            <button
              type="button"
              aria-label={label}
              className={btn('secondary', 'sm')}
              onClick={() => onPractise(pick.courseId, lecture, pick.kind === 'practice')}
            >
              {t('practise.goPractise')}
            </button>
          ) : (
            <Link
              to="/practise"
              search={{ courseId: pick.courseId, lecture }}
              aria-label={label}
              className={btn('secondary', 'sm')}
            >
              {t('practise.goPractise')}
            </Link>
          ))}
        {open}
      </div>
    </li>
  )
}
